'use client';

import type { TranslationKey } from '@/i18n/translate';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  createSocketAuthHeaders,
  getSocketAuthPayload,
  SOCKET_BASE_URL,
  socketAuth,
  type CallPeer,
  type JoinCallAck,
} from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export type CallPhase = 'requesting-media' | 'connecting' | 'in-call' | 'ended' | 'left' | 'error';

export interface RemotePeer extends CallPeer {
  stream: MediaStream;
  audio: boolean;
  video: boolean;
  connection: RTCPeerConnectionState;
  /** False until media first flowed: tells "could not connect" apart from "connection lost". */
  connectedOnce: boolean;
}

interface PeerLink {
  pc: RTCPeerConnection;
  /** This side sent the offer, so it also drives ICE restarts (avoids both sides offering). */
  initiator: boolean;
  /** Candidates that arrived before the remote description; applied right after it. */
  pendingCandidates: RTCIceCandidateInit[];
  stream: MediaStream;
  /** Failed ICE attempts since the link last connected; capped so a blocked network cannot loop forever. */
  restarts: number;
  /** Pending restart after a `disconnected` blip that may still recover on its own. */
  restartTimer: ReturnType<typeof setTimeout> | null;
}

interface SignalEvent {
  from: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface MediaStateEvent {
  peerId: string;
  audio: boolean;
  video: boolean;
}

const JOIN_TIMEOUT_MS = 10_000;
/** ICE restarts tried before a peer is shown as unreachable. */
const MAX_ICE_RESTARTS = 2;
/** How long a `disconnected` link may recover by itself before the initiator restarts ICE. */
/** A server message (already translated) or a local one to translate on render. */
export type CallError = { message: string } | { key: TranslationKey };

const DISCONNECT_GRACE_MS = 4_000;

/** Camera and mic if possible, else mic only, else nothing (listen-only). */
async function acquireLocalMedia(): Promise<{
  stream: MediaStream | null;
  warning: TranslationKey | null;
}> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return { stream: null, warning: 'call.noMedia' };
  }
  try {
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: true, video: true }), warning: null };
  } catch {
    try {
      return {
        stream: await navigator.mediaDevices.getUserMedia({ audio: true }),
        warning: 'call.audioOnly',
      };
    } catch {
      return {
        stream: null,
        warning: 'call.mediaBlocked',
      };
    }
  }
}

function videoTransceiver(pc: RTCPeerConnection): RTCRtpTransceiver | undefined {
  return pc.getTransceivers().find((t) => t.receiver.track.kind === 'video');
}

/**
 * Joins a team conference call: a peer-to-peer WebRTC mesh where the /calls socket only
 * relays offers, answers and ICE candidates. Whoever joins sends offers to everyone
 * already in the call, so two sides never offer to each other at once.
 */
export function useConferenceCall(callId: string) {
  const { businessId, isReady } = useBusinessAuth();

  const [phase, setPhase] = useState<CallPhase>('requesting-media');
  const [error, setError] = useState<CallError | null>(null);
  const [mediaWarning, setMediaWarning] = useState<TranslationKey | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<Record<string, RemotePeer>>({});
  const [audioOn, setAudioOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const [screenTrack, setScreenTrack] = useState<MediaStreamTrack | null>(null);

  const socketRef = useRef<Socket | null>(null);
  // Hash map keyed by peerId: O(1) routing of every incoming signal to its connection.
  const linksRef = useRef(new Map<string, PeerLink>());
  const localRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([]);
  const mediaStateRef = useRef({ audio: true, video: true });
  const teardownRef = useRef<(() => void) | null>(null);

  const patchPeer = useCallback((peerId: string, patch: Partial<RemotePeer>) => {
    setPeers((prev) => (prev[peerId] ? { ...prev, [peerId]: { ...prev[peerId], ...patch } } : prev));
  }, []);

  const emitMediaState = useCallback(() => {
    socketRef.current?.emit('call:media_state', mediaStateRef.current);
  }, []);

  useEffect(() => {
    if (!isReady || !callId) return;

    let active = true;
    const links = linksRef.current;

    const send = (to: string, body: Omit<SignalEvent, 'from'>) =>
      socketRef.current?.emit('call:signal', { to, ...body });

    const closePeer = (peerId: string) => {
      const link = links.get(peerId);
      if (link?.restartTimer) clearTimeout(link.restartTimer);
      link?.pc.close();
      links.delete(peerId);
      setPeers((prev) => {
        if (!prev[peerId]) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
    };

    const closeAll = () => {
      for (const peerId of [...links.keys()]) closePeer(peerId);
    };

    const createLink = (peer: CallPeer, initiator: boolean): PeerLink => {
      const existing = links.get(peer.peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const stream = new MediaStream();
      const link: PeerLink = {
        pc,
        initiator,
        pendingCandidates: [],
        stream,
        restarts: 0,
        restartTimer: null,
      };
      links.set(peer.peerId, link);

      if (initiator) {
        // Always send-and-receive both kinds, even without a camera or mic, so a camera
        // or screen share can be switched in later without renegotiating.
        const local = localRef.current;
        const streams = local ? [local] : [];
        const outgoingVideo = screenTrackRef.current ?? local?.getVideoTracks()[0] ?? null;
        pc.addTransceiver(local?.getAudioTracks()[0] ?? 'audio', { direction: 'sendrecv', streams });
        pc.addTransceiver(outgoingVideo ?? 'video', { direction: 'sendrecv', streams });
      }

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) send(peer.peerId, { candidate: candidate.toJSON() });
      };
      pc.ontrack = ({ track }) => {
        stream.getTracks()
          .filter((t) => t.kind === track.kind && t.id !== track.id)
          .forEach((t) => stream.removeTrack(t));
        if (!stream.getTrackById(track.id)) stream.addTrack(track);
        // New object reference so the tile re-renders with the new track.
        patchPeer(peer.peerId, { stream: new MediaStream(stream.getTracks()) });
      };
      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (link.restartTimer) {
          clearTimeout(link.restartTimer);
          link.restartTimer = null;
        }
        if (state === 'connected') {
          link.restarts = 0;
          patchPeer(peer.peerId, { connection: state, connectedOnce: true });
          return;
        }
        // Both sides count failures, so both give up together; only the initiator
        // restarts, because two sides offering at once would collide.
        if (state === 'failed') link.restarts += 1;
        const retry = state === 'failed' || state === 'disconnected';
        if (retry && link.restarts <= MAX_ICE_RESTARTS) {
          patchPeer(peer.peerId, { connection: 'connecting' });
          if (!link.initiator) return;
          link.restartTimer = setTimeout(
            () => {
              link.restartTimer = null;
              void restartIce(peer.peerId);
            },
            state === 'failed' ? 0 : DISCONNECT_GRACE_MS
          );
          return;
        }
        patchPeer(peer.peerId, { connection: state });
      };

      setPeers((prev) => ({
        ...prev,
        [peer.peerId]: {
          ...peer,
          stream,
          audio: true,
          video: true,
          connection: pc.connectionState,
          connectedOnce: false,
        },
      }));
      return link;
    };

    const sendOffer = async (peerId: string, iceRestart = false) => {
      const link = links.get(peerId);
      if (!link) return;
      const offer = await link.pc.createOffer({ iceRestart });
      await link.pc.setLocalDescription(offer);
      send(peerId, { description: link.pc.localDescription!.toJSON() });
    };

    const restartIce = async (peerId: string) => {
      try {
        await sendOffer(peerId, true);
      } catch {
        patchPeer(peerId, { connection: 'failed' });
      }
    };

    const flushCandidates = async (link: PeerLink) => {
      const queued = link.pendingCandidates.splice(0);
      for (const candidate of queued) {
        await link.pc.addIceCandidate(candidate).catch(() => undefined);
      }
    };

    const onSignal = async ({ from, description, candidate }: SignalEvent) => {
      try {
        if (description?.type === 'offer') {
          const link = createLink({ peerId: from, userId: '', name: '' }, false);
          await link.pc.setRemoteDescription(description);
          // Answer with our own tracks on the transceivers the offer created.
          const local = localRef.current;
          for (const transceiver of link.pc.getTransceivers()) {
            const kind = transceiver.receiver.track.kind;
            const track =
              kind === 'audio'
                ? (local?.getAudioTracks()[0] ?? null)
                : (screenTrackRef.current ?? local?.getVideoTracks()[0] ?? null);
            transceiver.direction = 'sendrecv';
            await transceiver.sender.replaceTrack(track);
          }
          await link.pc.setLocalDescription(await link.pc.createAnswer());
          send(from, { description: link.pc.localDescription!.toJSON() });
          await flushCandidates(link);
          emitMediaState();
        } else if (description?.type === 'answer') {
          const link = links.get(from);
          if (!link) return;
          await link.pc.setRemoteDescription(description);
          await flushCandidates(link);
        } else if (candidate) {
          const link = links.get(from);
          if (!link) return;
          if (link.pc.remoteDescription) await link.pc.addIceCandidate(candidate).catch(() => undefined);
          else link.pendingCandidates.push(candidate);
        }
      } catch {
        patchPeer(from, { connection: 'failed' });
      }
    };

    const join = async (socket: Socket) => {
      setPhase('connecting');
      try {
        const ack = (await socket
          .timeout(JOIN_TIMEOUT_MS)
          .emitWithAck('call:join', { callId })) as JoinCallAck;
        if (!active) return;
        iceServersRef.current = ack.iceServers;
        setPhase('in-call');
        emitMediaState();
        for (const peer of ack.peers) {
          createLink(peer, true);
          void sendOffer(peer.peerId).catch(() => patchPeer(peer.peerId, { connection: 'failed' }));
        }
      } catch {
        // A refused join (ended, full) arrives as an `error` event; this covers a timeout.
        if (active) {
          setPhase((p) => (p === 'error' || p === 'ended' ? p : 'error'));
          setError((e) => e ?? { key: 'call.joinError' });
        }
      }
    };

    async function start() {
      const { stream, warning } = await acquireLocalMedia();
      if (!active) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setMediaWarning(warning);
      const hasAudio = !!stream?.getAudioTracks().length;
      const hasVideo = !!stream?.getVideoTracks().length;
      mediaStateRef.current = { audio: hasAudio, video: hasVideo };
      setAudioOn(hasAudio);
      setVideoOn(hasVideo);

      let headers: Record<string, string>;
      try {
        headers = createSocketAuthHeaders(await getSocketAuthPayload(businessId));
      } catch {
        if (active) {
          setPhase('error');
          setError({ key: 'call.connectError' });
        }
        return;
      }
      if (!active) return;

      const socket = io(`${SOCKET_BASE_URL}/calls`, {
        transports: ['websocket', 'polling'],
        auth: socketAuth(businessId),
        extraHeaders: headers,
        transportOptions: { polling: { extraHeaders: headers } },
        withCredentials: true,
      });
      socketRef.current = socket;

      let joinedOnce = false;
      socket.on('connect', () => {
        // After a reconnect the server sees a new peer: drop the old links and rejoin.
        if (joinedOnce) closeAll();
        joinedOnce = true;
        void join(socket);
      });
      socket.on('call:peer_joined', (peer: CallPeer) => {
        // Their offer may have arrived first and created a nameless entry: fill it in.
        if (links.has(peer.peerId)) patchPeer(peer.peerId, { userId: peer.userId, name: peer.name });
        else createLink(peer, false);
      });
      socket.on('call:signal', (event: SignalEvent) => void onSignal(event));
      socket.on('call:peer_media_state', ({ peerId, audio, video }: MediaStateEvent) => {
        patchPeer(peerId, { audio, video });
      });
      socket.on('call:peer_left', ({ peerId }: { peerId: string }) => closePeer(peerId));
      socket.on('call:ended', () => {
        setPhase('ended');
        teardownRef.current?.();
      });
      socket.on('error', ({ message }: { message?: string }) => {
        setError(message ? { message } : { key: 'call.genericError' });
        setPhase((p) => (p === 'connecting' ? 'error' : p));
      });
      socket.on('connection_error', ({ message }: { message?: string }) => {
        setError(message ? { message } : { key: 'call.accessDenied' });
        setPhase('error');
      });
    }

    const teardown = () => {
      if (!active) return;
      active = false;
      closeAll();
      screenTrackRef.current?.stop();
      screenTrackRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      socketRef.current?.emit('call:leave');
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
    teardownRef.current = teardown;

    void start();
    return teardown;
  }, [isReady, businessId, callId, patchPeer, emitMediaState]);

  const toggleAudio = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    mediaStateRef.current = { ...mediaStateRef.current, audio: track.enabled };
    setAudioOn(track.enabled);
    emitMediaState();
  }, [emitMediaState]);

  const toggleVideo = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    mediaStateRef.current = { ...mediaStateRef.current, video: track.enabled || !!screenTrackRef.current };
    setVideoOn(track.enabled);
    emitMediaState();
  }, [emitMediaState]);

  const replaceOutgoingVideo = useCallback(async (track: MediaStreamTrack | null) => {
    await Promise.all(
      [...linksRef.current.values()].map((link) =>
        videoTransceiver(link.pc)?.sender.replaceTrack(track).catch(() => undefined)
      )
    );
  }, []);

  const stopScreenShare = useCallback(async () => {
    const screen = screenTrackRef.current;
    if (!screen) return;
    screenTrackRef.current = null;
    screen.stop();
    setScreenTrack(null);
    const camera = localRef.current?.getVideoTracks()[0] ?? null;
    await replaceOutgoingVideo(camera);
    mediaStateRef.current = { ...mediaStateRef.current, video: !!camera?.enabled };
    emitMediaState();
  }, [replaceOutgoingVideo, emitMediaState]);

  const toggleScreenShare = useCallback(async () => {
    if (screenTrackRef.current) {
      await stopScreenShare();
      return;
    }
    let screen: MediaStreamTrack | undefined;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screen = display.getVideoTracks()[0];
    } catch {
      return; // The user cancelled the picker.
    }
    if (!screen) return;
    screenTrackRef.current = screen;
    // The browser's own "Stop sharing" button ends the track.
    screen.onended = () => void stopScreenShare();
    setScreenTrack(screen);
    await replaceOutgoingVideo(screen);
    mediaStateRef.current = { ...mediaStateRef.current, video: true };
    emitMediaState();
  }, [replaceOutgoingVideo, stopScreenShare, emitMediaState]);

  /** Leaves the call; others stay connected. The call ends when the last person leaves. */
  const leave = useCallback(() => {
    teardownRef.current?.();
    setPhase('left');
  }, []);

  return {
    phase,
    error,
    mediaWarning,
    localStream,
    screenTrack,
    peers: Object.values(peers),
    audioOn,
    videoOn,
    sharing: !!screenTrack,
    canShareScreen: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia,
    hasMic: !!localStream?.getAudioTracks().length,
    hasCamera: !!localStream?.getVideoTracks().length,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    leave,
  };
}
