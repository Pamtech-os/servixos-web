'use client';

import { useQuery } from '@tanstack/react-query';
import { twoFactor } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const TWO_FACTOR_STATUS_KEY = 'two-factor-status';

export function useTwoFactorStatus() {
  const { auth, businessId, isReady } = useBusinessAuth();

  return useQuery({
    // Keyed by user too: owners and staff of the same business each have their own 2FA.
    queryKey: [TWO_FACTOR_STATUS_KEY, businessId, auth.user?.id],
    queryFn: () => twoFactor.status(businessId),
    enabled: isReady,
  });
}
