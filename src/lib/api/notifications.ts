import type { PaginationMeta } from '@/lib/pagination';
import { protectedGet, protectedRequest } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Unknown future types render as a generic notification (title and body only). */
export type NotificationType =
  | 'new_booking'
  | 'contract_signed'
  | 'conference_call_started'
  | 'support_ticket_resolved'
  | 'support_ticket_replied'
  | 'online_payment_received'
  | 'online_payment_disputed'
  | 'ai_credits_low'
  | 'ai_credits_exhausted'
  | 'review_received'
  | 'client_message'
  | 'profile_change_approved'
  | 'profile_change_rejected'
  | (string & {});

export interface NotificationView {
  id: string;
  type: NotificationType;
  /** Ready to show. */
  title: string;
  /** Ready to show. */
  body: string;
  data: {
    requestId: string | null;
    clientName: string | null;
    service: string | null;
    /** Calendar day at UTC midnight. */
    requestedDate: string | null;
    /** Set on `contract_signed`; null for other types. */
    contractId: string | null;
    /** Set on `contract_signed`; null for other types. */
    jobId: string | null;
    /** Set on `conference_call_started`; null for other types. Older payloads omit it. */
    callId?: string | null;
    /** Set on `support_ticket_resolved` and `support_ticket_replied`; null for other types. Older payloads omit it. */
    ticketId?: string | null;
    /** e.g. "T-1001". Set on `support_ticket_resolved` and `support_ticket_replied`; null for other types. */
    ticketNumber?: string | null;
    /** Set on `online_payment_received` / `online_payment_disputed`. Older payloads omit it. */
    invoiceId?: string | null;
    /** e.g. "INV-0042". Set on `online_payment_received` / `online_payment_disputed`. */
    invoiceNumber?: string | null;
    /** 80 or 100 on `ai_credits_low` / `ai_credits_exhausted`; null for other types. */
    percentUsed?: number | null;
    /** Set on `ai_credits_low` / `ai_credits_exhausted`; null for other types. */
    resetsAt?: string | null;
    /** Stars (1–5) on `review_received`; null for other types. Older payloads omit it. */
    rating?: number | null;
    /** The client whose chat a `client_message` opens. Older payloads omit it. */
    clientId?: string | null;
  };
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsQuery {
  page?: number;
  /** 1–50, default 20. */
  limit?: number;
  unread?: boolean;
}

export interface NotificationsResult {
  data: NotificationView[];
  meta: PaginationMeta;
  /** The full unread total, whatever the page or filter. */
  unreadCount: number;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const notifications = {
  list: async (businessId: string, query: NotificationsQuery = {}): Promise<NotificationsResult> => {
    const params = new URLSearchParams();
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));
    if (query.unread != null) params.set('unread', String(query.unread));
    const qs = params.toString();

    const envelope = await protectedGet<NotificationView[]>(
      `/notifications${qs ? `?${qs}` : ''}`,
      businessId
    );
    return {
      data: envelope.data,
      meta: envelope.meta!,
      unreadCount: envelope.statistics?.unreadCount ?? 0,
    };
  },

  unreadCount: async (businessId: string): Promise<number> => {
    const envelope = await protectedGet<{ unreadCount: number }>(
      '/notifications/unread-count',
      businessId
    );
    return envelope.data.unreadCount;
  },

  markRead: (businessId: string, id: string): Promise<NotificationView> =>
    protectedRequest<NotificationView>('PATCH', `/notifications/${id}/read`, businessId),

  markAllRead: (businessId: string): Promise<{ updated: number }> =>
    protectedRequest<{ updated: number }>('PATCH', '/notifications/read-all', businessId),
};
