'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { profileChanges, type ProfileChangeInput } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { PROFILE_CHANGES_KEY } from '@/hooks/queries/use-profile-changes';

export function useSubmitProfileChange() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ProfileChangeInput) => profileChanges.submit(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [PROFILE_CHANGES_KEY, businessId] });
    },
  });
}

export function useCancelProfileChange() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) => profileChanges.cancel(businessId, requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [PROFILE_CHANGES_KEY, businessId] });
    },
  });
}
