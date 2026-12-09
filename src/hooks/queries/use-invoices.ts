'use client';

import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { invoices, type InvoicesQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export function useInvoices(query: InvoicesQuery = {}, options: { enabled?: boolean } = {}) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['invoices', businessId, query],
    queryFn: () => invoices.list(businessId, query),
    enabled: isReady && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

/** A client's invoices that still have a balance left to pay. */
export function useOpenInvoices(clientId: string | undefined) {
  const result = useInvoices({ clientId, limit: 50 }, { enabled: !!clientId });
  const openInvoices = clientId
    ? (result.data?.data ?? []).filter(
        (inv) =>
          // keepPreviousData can briefly serve the last client's list, so match the owner too
          (typeof inv.clientId === 'string' ? inv.clientId : inv.clientId?._id) === clientId &&
          inv.status !== 'paid' &&
          inv.totalAmount - inv.amountPaid > 0
      )
    : [];
  return { openInvoices, isLoading: !!clientId && result.isLoading };
}

export function useInvoice(id: string) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['invoices', businessId, id],
    queryFn: () => invoices.get(businessId, id),
    enabled: isReady && !!id,
  });
}
