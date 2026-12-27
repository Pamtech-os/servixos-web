'use client';

import { useQuery } from '@tanstack/react-query';
import { profileChanges } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const PROFILE_CHANGES_KEY = 'profile-changes';

/** Owner only: the locked onboarding details, the open request and the last outcome. */
export function useProfileChanges(enabled: boolean) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [PROFILE_CHANGES_KEY, businessId],
    queryFn: () => profileChanges.get(businessId),
    enabled: isReady && enabled,
    staleTime: 60_000,
  });
}
