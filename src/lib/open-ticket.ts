import type { useRouter } from 'next/navigation';

export const OPEN_TICKET_EVENT = 'servixos:open-ticket';

/**
 * Opens a support ticket's detail. On /support the page is already mounted and only reads
 * its `?ticket=` link on mount, so it is told directly through a window event instead.
 */
export function openSupportTicket(router: ReturnType<typeof useRouter>, ticketId: string) {
  if (window.location.pathname === '/support') {
    window.dispatchEvent(new CustomEvent<string>(OPEN_TICKET_EVENT, { detail: ticketId }));
  } else {
    router.push(`/support?ticket=${encodeURIComponent(ticketId)}`);
  }
}
