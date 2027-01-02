import type { useRouter } from 'next/navigation';
import type { NotificationView } from '@/lib/api-client';
import { openInvoice } from '@/lib/open-invoice';
import { openJob } from '@/lib/open-job';
import { openSettingsTab } from '@/lib/open-settings-tab';
import { openServiceRequest } from '@/lib/open-request';
import { openSupportTicket } from '@/lib/open-ticket';

export interface NotificationTarget {
  label: string;
  open: (router: ReturnType<typeof useRouter>) => void;
}

/** Where clicking a notification leads, or null when it has nothing to open. */
export function getNotificationTarget(notification: NotificationView): NotificationTarget | null {
  const { jobId, requestId, callId, ticketId, invoiceNumber, clientId } = notification.data ?? {};
  if (notification.type === 'ai_credits_low' || notification.type === 'ai_credits_exhausted') {
    return { label: 'View AI credits', open: (router) => openSettingsTab(router, 'ai-credits') };
  }
  if (notification.type === 'conference_call_started' && callId) {
    return { label: 'Join call', open: (router) => router.push(`/calls/${callId}`) };
  }
  if (
    (notification.type === 'support_ticket_resolved' ||
      notification.type === 'support_ticket_replied') &&
    ticketId
  ) {
    return { label: 'View ticket', open: (router) => openSupportTicket(router, ticketId) };
  }
  if (
    (notification.type === 'online_payment_received' ||
      notification.type === 'online_payment_disputed') &&
    invoiceNumber
  ) {
    return { label: 'View invoice', open: (router) => openInvoice(router, invoiceNumber) };
  }
  if (
    notification.type === 'profile_change_approved' ||
    notification.type === 'profile_change_rejected'
  ) {
    return { label: 'View profile', open: (router) => openSettingsTab(router, 'business') };
  }
  if (notification.type === 'client_message' && clientId) {
    return {
      label: 'Reply',
      open: (router) => router.push(`/clients/${clientId}?tab=messages`),
    };
  }
  if (notification.type === 'review_received') {
    return { label: 'View reviews', open: (router) => router.push('/reviews') };
  }
  if (notification.type === 'contract_signed' && jobId) {
    return { label: 'View job', open: (router) => openJob(router, jobId) };
  }
  if (requestId) {
    return { label: 'View request', open: (router) => openServiceRequest(router, requestId) };
  }
  if (jobId) {
    return { label: 'View job', open: (router) => openJob(router, jobId) };
  }
  return null;
}
