'use client';

import { useMutation } from '@tanstack/react-query';
import { onlinePayments } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

/** Gets a single-use Stripe onboarding link and sends the browser there. */
export function useConnectStripe() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'redirecting' },
    mutationFn: () => onlinePayments.connect(businessId),
    onSuccess: ({ url }) => window.location.assign(url),
  });
}
