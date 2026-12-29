'use client';

import { useQuery } from '@tanstack/react-query';
import { auth as authApi } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const ME_KEY = 'me';

/**
 * The signed-in user's role and permissions (GET /auth/me). Keyed by user as
 * well as business so a different account signing in on the same tab never
 * sees the previous user's cached access. Refetched on focus so a role change
 * made by the owner shows up without signing in again.
 */
export function useMe() {
  const { auth, businessId, isReady } = useBusinessAuth();
  const userId = auth.user?.id ?? '';

  return useQuery({
    queryKey: [ME_KEY, businessId, userId],
    queryFn: () => authApi.me(businessId),
    enabled: isReady && !!userId,
    // A role change still shows on return to the tab, but switching tabs back and forth
    // does not download it again each time.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}
