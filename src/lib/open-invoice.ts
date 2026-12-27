import type { useRouter } from 'next/navigation';

export const OPEN_INVOICE_EVENT = 'servixos:open-invoice';

/**
 * Shows an invoice by searching the invoice list for its number. On /invoices the page is
 * already mounted and only reads its `?invoice=` link on mount, so it is told through a window event.
 */
export function openInvoice(router: ReturnType<typeof useRouter>, invoiceNumber: string) {
  if (window.location.pathname === '/invoices') {
    window.dispatchEvent(new CustomEvent<string>(OPEN_INVOICE_EVENT, { detail: invoiceNumber }));
  } else {
    router.push(`/invoices?invoice=${encodeURIComponent(invoiceNumber)}`);
  }
}
