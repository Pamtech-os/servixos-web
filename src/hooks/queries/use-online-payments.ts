'use client';

import { useQuery } from '@tanstack/react-query';
import { onlinePayments } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const ONLINE_PAYMENTS_KEY = 'online-payments';

export function useOnlinePaymentsStatus(enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [ONLINE_PAYMENTS_KEY, businessId],
    queryFn: () => onlinePayments.status(businessId),
    enabled: isReady && enabled,
    // Status changes on Stripe's side while the owner is away; always show the latest.
    staleTime: 0,
  });
}

/**
 * Whether the business records client payments by hand. Hidden while loading so
 * gateway businesses never see the button flash; shown if the status can't be read
 * (no payments.view), leaving the API to refuse where it must.
 */
export function useManualPayments(): boolean {
  const { data, isError } = useOnlinePaymentsStatus();
  if (isError) return true;
  return data?.manualPayments === true;
}
