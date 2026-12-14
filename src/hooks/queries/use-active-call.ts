'use client';

import { useQuery } from '@tanstack/react-query';
import { calls } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const ACTIVE_CALL_KEY = 'active-call';

/**
 * The team's running conference call, or null. Kept live by the app-wide /chat
 * socket (call_started / call_updated / call_ended), so it never needs polling.
 */
export function useActiveCall() {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [ACTIVE_CALL_KEY, businessId],
    queryFn: () => calls.active(businessId),
    enabled: isReady,
    staleTime: 30_000,
  });
}
