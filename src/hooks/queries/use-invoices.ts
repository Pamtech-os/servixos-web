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

/**
 * A client's invoices that still have a balance left to pay, including partially
 * paid ones, until the final balance is settled.
 */
export function useOpenInvoices(clientId: string | undefined) {
  const { businessId, isReady } = useBusinessAuth();
  const result = useQuery({
    // Under ['invoices', businessId] so recording/deleting a payment refetches it.
    queryKey: ['invoices', businessId, 'payable', clientId],
    queryFn: () => invoices.payable(businessId, clientId!),
    enabled: isReady && !!clientId,
  });
  const openInvoices = clientId
    ? (result.data ?? []).filter((inv) => inv.totalAmount - inv.amountPaid > 0)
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
