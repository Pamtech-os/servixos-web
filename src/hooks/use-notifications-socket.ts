'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  createSocketAuthHeaders,
  getSocketAuthPayload,
  SOCKET_BASE_URL,
  socketAuth,
  type CallParticipant,
  type CallView,
  type NotificationsResult,
  type NotificationView,
  type TeamMessage,
} from '@/lib/api-client';
import { ACTIVE_CALL_KEY } from '@/hooks/queries/use-active-call';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { NOTIFICATIONS_KEY, NOTIFICATIONS_UNREAD_KEY } from '@/hooks/queries/use-notifications';
import { AI_PRIORITIES_KEY } from '@/hooks/queries/use-ai-priorities';
import { AI_SUGGESTIONS_KEY, trackedSuggestionsKey } from '@/hooks/queries/use-ai-suggestions';
import { JOB_WORKFLOW_KEY } from '@/hooks/queries/use-jobs';
import { AI_CREDITS_KEY } from '@/hooks/queries/use-ai-credits';
import { CLOCK_ME_KEY, EMPLOYEE_CLOCK_STATUS_KEY } from '@/hooks/queries/use-employees';

const SERVER_DISCONNECT_RETRY_MS = 5_000;

interface AiSuggestionsChangedEvent {
  reason: 'job_created' | 'contract_signed' | (string & {});
  jobId?: string;
}

interface CallUpdatedEvent {
  callId: string;
  participants: CallParticipant[];
}

/**
 * Keeps an app-wide /chat connection for `notification_created` and `ai_suggestions_changed`,
 * updates the bell's cache and hands each new notification to `onNotification` exactly once.
 * Team chat messages go to `onTeamMessage`, so they can pop up on any page.
 */
export function useNotificationsSocket(
  onNotification: (notification: NotificationView) => void,
  onTeamMessage?: (message: TeamMessage) => void
) {
  const { businessId, isReady } = useBusinessAuth();
  const queryClient = useQueryClient();
  const onNotificationRef = useRef(onNotification);
  onNotificationRef.current = onNotification;
  const onTeamMessageRef = useRef(onTeamMessage);
  onTeamMessageRef.current = onTeamMessage;

  useEffect(() => {
    if (!isReady) return;

    let active = true;
    let socket: Socket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    // Every open tab of this user receives the event; ids guard against duplicate deliveries.
    const seen = new Set<string>();
    const listKey = [NOTIFICATIONS_KEY, businessId];
    const unreadKey = [NOTIFICATIONS_UNREAD_KEY, businessId];
    const suggestionsKey = [AI_SUGGESTIONS_KEY, businessId];
    const activeCallKey = [ACTIVE_CALL_KEY, businessId];

    async function connect() {
      let authPayload;
      try {
        authPayload = await getSocketAuthPayload(businessId);
      } catch {
        if (active) retryTimer = setTimeout(() => void connect(), SERVER_DISCONNECT_RETRY_MS);
        return;
      }
      if (!active) return;
      const headers = createSocketAuthHeaders(authPayload);

      socket = io(`${SOCKET_BASE_URL}/chat`, {
        transports: ['websocket', 'polling'],
        auth: socketAuth(businessId),
        extraHeaders: headers,
        transportOptions: { polling: { extraHeaders: headers } },
        withCredentials: true,
      });

      socket.on('notification_created', ({ notification }: { notification: NotificationView }) => {
        if (!notification?.id || seen.has(notification.id)) return;
        seen.add(notification.id);

        queryClient.setQueryData<number>(unreadKey, (prev) => (prev ?? 0) + 1);
        queryClient.setQueryData<NotificationsResult>(listKey, (prev) =>
          prev ? { ...prev, unreadCount: prev.unreadCount + 1, data: [notification, ...prev.data] } : prev
        );
        if (notification.type === 'new_booking') {
          void queryClient.invalidateQueries({ queryKey: ['requests', businessId] });
          void queryClient.invalidateQueries({ queryKey: [AI_PRIORITIES_KEY, businessId] });
        } else if (notification.type === 'contract_signed') {
          void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
        } else if (
          notification.type === 'support_ticket_resolved' ||
          notification.type === 'support_ticket_replied'
        ) {
          // The list and an open ticket dialog should show the new status or reply.
          void queryClient.invalidateQueries({ queryKey: ['support-tickets', businessId] });
        } else if (
          notification.type === 'online_payment_received' ||
          notification.type === 'online_payment_disputed'
        ) {
          void queryClient.invalidateQueries({ queryKey: ['payments', businessId] });
          void queryClient.invalidateQueries({ queryKey: ['invoices', businessId] });
        } else if (notification.type === 'review_received') {
          // Covers both the reviews list and the rating stats.
          void queryClient.invalidateQueries({ queryKey: ['reviews'] });
        } else if (
          notification.type === 'ai_credits_low' ||
          notification.type === 'ai_credits_exhausted'
        ) {
          void queryClient.invalidateQueries({ queryKey: [AI_CREDITS_KEY, businessId] });
        }
        // Payments and signatures settle tracked outcomes; only refetches while the panel is open.
        void queryClient.invalidateQueries({ queryKey: trackedSuggestionsKey(businessId) });
        onNotificationRef.current(notification);
      });

      socket.on('team_message_sent', ({ message }: { message: TeamMessage }) => {
        if (!message?.id || seen.has(message.id)) return;
        seen.add(message.id);
        onTeamMessageRef.current?.(message);
      });

      // The panel's next steps changed outside this tab (a job was created, a client signed).
      socket.on('ai_suggestions_changed', (event: AiSuggestionsChangedEvent | undefined) => {
        void queryClient.invalidateQueries({ queryKey: suggestionsKey });
        if (event?.jobId) {
          void queryClient.invalidateQueries({
            queryKey: [JOB_WORKFLOW_KEY, businessId, event.jobId],
          });
        }
      });

      // Team conference calls: keep the "Join call" banner and Teams button current.
      socket.on('call_started', ({ call }: { call: CallView }) => {
        if (call?.id) queryClient.setQueryData<CallView | null>(activeCallKey, call);
      });
      socket.on('call_updated', ({ callId, participants }: CallUpdatedEvent) => {
        const current = queryClient.getQueryData<CallView | null>(activeCallKey);
        if (current?.id === callId) {
          queryClient.setQueryData<CallView | null>(activeCallKey, { ...current, participants });
        } else {
          // A call this tab has not heard of yet (e.g. it connected mid-call): fetch it.
          void queryClient.invalidateQueries({ queryKey: activeCallKey });
        }
      });
      socket.on('call_ended', ({ call }: { call: CallView }) => {
        queryClient.setQueryData<CallView | null>(activeCallKey, (prev) =>
          prev && prev.id !== call?.id ? prev : null
        );
      });

      // Someone clocked in or out, or took or ended a break: refresh only what shows it.
      socket.on('clock_updated', ({ employeeId }: { employeeId?: string }) => {
        void queryClient.invalidateQueries({ queryKey: [CLOCK_ME_KEY, businessId] });
        if (employeeId) {
          void queryClient.invalidateQueries({
            queryKey: [EMPLOYEE_CLOCK_STATUS_KEY, businessId, employeeId],
          });
        }
      });

      // Events sent while disconnected are not replayed, so resync on every reconnect.
      let isInitialConnect = true;
      socket.on('connect', () => {
        if (isInitialConnect) {
          isInitialConnect = false;
          return;
        }
        void queryClient.invalidateQueries({ queryKey: unreadKey });
        void queryClient.invalidateQueries({ queryKey: listKey });
        void queryClient.invalidateQueries({ queryKey: suggestionsKey });
        void queryClient.invalidateQueries({ queryKey: activeCallKey });
        void queryClient.invalidateQueries({ queryKey: [CLOCK_ME_KEY, businessId] });
        void queryClient.invalidateQueries({ queryKey: [EMPLOYEE_CLOCK_STATUS_KEY, businessId] });
      });

      // A server-side disconnect (e.g. a rejected handshake) turns off socket.io's own
      // reconnection, so retry manually; each attempt fetches a fresh socket token.
      socket.on('disconnect', (reason) => {
        if (reason !== 'io server disconnect' || !active) return;
        retryTimer = setTimeout(() => socket?.connect(), SERVER_DISCONNECT_RETRY_MS);
      });
    }

    void connect();

    return () => {
      active = false;
      clearTimeout(retryTimer);
      socket?.disconnect();
    };
  }, [isReady, businessId, queryClient]);
}
