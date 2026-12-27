import { protectedGet, protectedRequestWithMessage } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CallParticipant {
  userId: string;
  name: string;
}

/** A team conference call (REST responses and the /chat call events). */
export interface CallView {
  id: string;
  status: 'active' | 'ended';
  startedBy: string;
  startedByName: string;
  startedAt: string;
  endedAt: string | null;
  /** Distinct people in the call right now. */
  participants: CallParticipant[];
}

/** One browser tab in the call (a person in two tabs is two peers). */
export interface CallPeer {
  peerId: string;
  userId: string;
  name: string;
}

export interface JoinCallAck {
  callId: string;
  peerId: string;
  peers: CallPeer[];
  iceServers: RTCIceServer[];
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const calls = {
  /** Starts a call, or returns the one already running so everyone lands in the same call. */
  start: async (businessId: string): Promise<{ call: CallView; message: string }> => {
    const { data, message } = await protectedRequestWithMessage<CallView>(
      'POST',
      '/calls',
      businessId
    );
    return { call: data, message };
  },

  active: async (businessId: string): Promise<CallView | null> =>
    (await protectedGet<CallView | null>('/calls/active', businessId)).data,

  end: async (businessId: string, id: string): Promise<CallView> =>
    (await protectedRequestWithMessage<CallView>('POST', `/calls/${id}/end`, businessId)).data,
};
