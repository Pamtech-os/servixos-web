'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { calls, type CallView } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { ACTIVE_CALL_KEY } from '@/hooks/queries/use-active-call';

/** Starts a team call (or gets the running one) and caches it as the active call. */
export function useStartCall() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => calls.start(businessId),
    onSuccess: ({ call }) => {
      queryClient.setQueryData<CallView | null>([ACTIVE_CALL_KEY, businessId], call);
    },
  });
}

/** Ends the call for everyone (the starter or the owner only). */
export function useEndCall() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => calls.end(businessId, id),
    onSuccess: () => {
      queryClient.setQueryData<CallView | null>([ACTIVE_CALL_KEY, businessId], null);
    },
  });
}
