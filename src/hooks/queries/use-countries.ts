'use client';

import { useQuery } from '@tanstack/react-query';
import { countries } from '@/lib/api-client';

/** Countries open to new signups. Static server data, so it is kept for the session. */
export function useSignupCountries() {
  return useQuery({
    queryKey: ['signup-countries'],
    queryFn: () => countries.list(),
    staleTime: 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });
}
