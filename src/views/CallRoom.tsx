'use client';

import { useT } from '@/i18n/I18nProvider';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Loader2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Users,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/components/ui/sonner';
import { useConferenceCall, type RemotePeer } from '@/hooks/use-conference-call';
import { useSpeaking } from '@/hooks/use-speaking';
import { useActiveCall } from '@/hooks/queries/use-active-call';
import { useEndCall } from '@/hooks/mutations/use-calls';
import { usePermissions } from '@/hooks/permissions/use-permissions';
import { useAuth } from '@/contexts/AuthContext';
import { getApiErrorMessage } from '@/common/network/http-client';
import { cn } from '@/lib/utils';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Grid columns that keep tiles large: 1, 2, then 3 across. */
function gridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1';
  if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
}

interface TileProps {
  name: string;
  stream: MediaStream | null;
  showVideo: boolean;
  audioOn: boolean;
  isLocal?: boolean;
  mirrored?: boolean;
  status?: PeerStatus | null;
  /** Bumped after a click so tiles retry playback the browser blocked. */
  playAttempt?: number;
  onPlaybackBlocked?: () => void;
}

const VideoTile = ({
  name,
  stream,
  showVideo,
  audioOn,
  isLocal,
  mirrored,
  status,
  playAttempt = 0,
  onPlaybackBlocked,
}: TileProps) => {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const speaking = useSpeaking(stream, audioOn && !status);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (!stream) return;
    // autoPlay alone fails silently when the browser wants a click before playing sound.
    el.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'NotAllowedError') onPlaybackBlocked?.();
    });
  }, [stream, playAttempt, onPlaybackBlocked]);

  return (
    <div
      className={cn(
        'relative aspect-video overflow-hidden rounded-xl border border-border bg-muted transition-shadow',
        speaking && 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-background'
      )}
    >
      {/* Always mounted so remote audio keeps playing while the camera is off. */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={cn(
          'h-full w-full object-cover',
          mirrored && '-scale-x-100',
          !showVideo && 'invisible'
        )}
      />
      {!showVideo && (
        <div className='absolute inset-0 flex items-center justify-center'>
          <div className='flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary text-lg font-semibold text-primary-foreground sm:h-20 sm:w-20 sm:text-xl'>
            {initials(name)}
          </div>
        </div>
      )}
      {status && (
        <div className='absolute inset-0 flex items-center justify-center gap-2 bg-background/60 text-sm font-medium backdrop-blur-sm'>
          {status === 'call.connecting' ? <Loader2 size={16} className='animate-spin' /> : <WifiOff size={16} />}
          {t(status)}
        </div>
      )}
      <div className='absolute bottom-2 start-2 flex max-w-[80%] items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white'>
        {!audioOn && <MicOff size={12} className='shrink-0 text-rose-300' />}
        {speaking && <Mic size={12} className='shrink-0 text-emerald-300' />}
        <span className='truncate'>{isLocal ? t('call.you', { name }) : name || t('call.joiningName')}</span>
      </div>
    </div>
  );
};

type PeerStatus = 'call.lost' | 'call.failed' | 'call.connecting';

function peerStatus(peer: RemotePeer): PeerStatus | null {
  if (peer.connection === 'connected') return null;
  if (peer.connection === 'failed' || peer.connection === 'closed') {
    // Never connected at all: a firewall or strict NAT is blocking a direct link.
    return peer.connectedOnce ? 'call.lost' : 'call.failed';
  }
  return 'call.connecting';
}

const CallRoom = () => {
  const t = useT();
  const params = useParams<{ id: string }>();
  const callId = params?.id ?? '';
  const router = useRouter();
  const { auth } = useAuth();
  const { isOwner } = usePermissions();
  const { data: activeCall } = useActiveCall();
  const endCall = useEndCall();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [playAttempt, setPlayAttempt] = useState(0);
  const handlePlaybackBlocked = useCallback(() => setPlaybackBlocked(true), []);
  const enableSound = () => {
    setPlaybackBlocked(false);
    setPlayAttempt((n) => n + 1);
  };

  const call = useConferenceCall(callId);
  const meta = activeCall?.id === callId ? activeCall : null;
  const myName = auth.user ? `${auth.user.firstName} ${auth.user.lastName}`.trim() : 'You';
  const canEndForAll = !!meta && (meta.startedBy === auth.user?.id || isOwner);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (call.mediaWarning) toast.warning(t(call.mediaWarning));
  }, [call.mediaWarning, t]);

  // One stream per shared track, so the preview is not reset on every timer tick.
  const screenStream = useMemo(
    () => (call.screenTrack ? new MediaStream([call.screenTrack]) : null),
    [call.screenTrack]
  );

  const backToTeams = () => router.push('/teams?tab=communications');

  const handleLeave = () => {
    call.leave();
    backToTeams();
  };

  const handleEndForAll = async () => {
    try {
      await endCall.mutateAsync(callId);
      call.leave();
      toast.success(t('call.endedAll'));
      backToTeams();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (call.phase === 'ended' || call.phase === 'error') {
    const ended = call.phase === 'ended';
    return (
      <Card className='mx-auto mt-10 max-w-md'>
        <CardContent className='space-y-4 p-6 text-center'>
          <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted'>
            <PhoneOff size={20} />
          </div>
          <div>
            <h1 className='font-display text-lg font-semibold'>
              {ended ? t('call.ended') : t('call.joinFailed')}
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              {ended
                ? t('call.disconnected')
                : call.error && ('key' in call.error ? t(call.error.key) : call.error.message)}
            </p>
          </div>
          <Button onClick={backToTeams} className='w-full'>
            {t('call.backToTeams')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const localShowsVideo = call.sharing || (call.hasCamera && call.videoOn);
  const tileCount = call.peers.length + 1;

  return (
    <div className='flex min-h-[calc(100dvh-8rem)] flex-col gap-4'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='font-display text-xl font-bold'>{t('call.title')}</h1>
          <p className='text-sm text-muted-foreground'>
            {meta
              ? t('call.startedBy', {
                  name: meta.startedByName,
                  elapsed: formatElapsed(now - new Date(meta.startedAt).getTime()),
                })
              : t('call.connecting')}
          </p>
        </div>
        <span className='inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium'>
          <Users size={13} /> {t('call.inCall', { count: tileCount })}
        </span>
      </div>

      {call.phase !== 'in-call' && (
        <div className='flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm'>
          <Loader2 size={14} className='animate-spin' />
          {call.phase === 'requesting-media' ? t('call.allowMedia') : t('call.joining')}
        </div>
      )}

      {playbackBlocked && (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm'>
          <span>{t('call.soundPaused')}</span>
          <Button size='sm' className='gap-1.5' onClick={enableSound}>
            <Volume2 size={14} /> {t('call.turnOnSound')}
          </Button>
        </div>
      )}

      {call.peers.some((peer) => peerStatus(peer) === 'call.failed') && (
        <div className='rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground'>
          {t('call.unreachable')}
        </div>
      )}

      <div className={cn('grid flex-1 content-start gap-3', gridClass(tileCount))}>
        <VideoTile
          name={myName}
          stream={screenStream ?? call.localStream}
          showVideo={localShowsVideo}
          audioOn={call.hasMic && call.audioOn}
          mirrored={!call.sharing}
          isLocal
        />
        {call.peers.map((peer) => (
          <VideoTile
            key={peer.peerId}
            name={peer.name}
            stream={peer.stream}
            showVideo={peer.video && peer.stream.getVideoTracks().length > 0}
            audioOn={peer.audio}
            status={peerStatus(peer)}
            playAttempt={playAttempt}
            onPlaybackBlocked={handlePlaybackBlocked}
          />
        ))}
      </div>

      {call.phase === 'in-call' && call.peers.length === 0 && (
        <p className='text-center text-sm text-muted-foreground'>
          {t('call.waiting')}
        </p>
      )}

      <div className='sticky bottom-3 z-10 mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur'>
        <Button
          variant={call.audioOn ? 'outline' : 'destructive'}
          size='icon'
          className='h-11 w-11 rounded-full'
          onClick={call.toggleAudio}
          disabled={!call.hasMic}
          aria-label={call.audioOn ? t('call.mute') : t('call.unmute')}
          title={
            call.hasMic
              ? call.audioOn
                ? t('call.muteShort')
                : t('call.unmuteShort')
              : t('call.noMic')
          }
        >
          {call.audioOn && call.hasMic ? <Mic size={18} /> : <MicOff size={18} />}
        </Button>
        <Button
          variant={call.videoOn ? 'outline' : 'destructive'}
          size='icon'
          className='h-11 w-11 rounded-full'
          onClick={call.toggleVideo}
          disabled={!call.hasCamera}
          aria-label={call.videoOn ? t('call.cameraOffLabel') : t('call.cameraOnLabel')}
          title={
            call.hasCamera
              ? call.videoOn
                ? t('call.cameraOff')
                : t('call.cameraOn')
              : t('call.noCamera')
          }
        >
          {call.videoOn && call.hasCamera ? <Video size={18} /> : <VideoOff size={18} />}
        </Button>
        {call.canShareScreen && (
          <Button
            variant={call.sharing ? 'default' : 'outline'}
            size='icon'
            className='hidden h-11 w-11 rounded-full sm:inline-flex'
            onClick={() => void call.toggleScreenShare()}
            disabled={call.phase !== 'in-call'}
            aria-label={call.sharing ? t('call.stopShareLabel') : t('call.shareScreen')}
            title={call.sharing ? t('call.stopShare') : t('call.shareScreen')}
          >
            <MonitorUp size={18} />
          </Button>
        )}
        <Button variant='destructive' className='h-11 gap-2 rounded-full px-5' onClick={handleLeave}>
          <PhoneOff size={16} /> {t('call.leave')}
        </Button>
        {canEndForAll && (
          <Button
            variant='outline'
            className='h-11 rounded-full px-4 text-destructive hover:text-destructive'
            onClick={() => setConfirmEnd(true)}
          >
            {t('call.endForAll')}
          </Button>
        )}
      </div>

      <AlertDialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('call.endTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('call.endBody')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('call.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleEndForAll()}
              disabled={endCall.isPending}
              className='bg-destructive text-destructive-foreground hover:bg-destructive/90'
            >
              {t('call.endCall')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CallRoom;
