'use client';

import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { appAccess, type AppAvailability, type AppModuleKey } from '@/lib/api/app-access';

export const APP_ACCESS_KEY = 'app-access';

/** Admin switches reach the API within 15 seconds; checking every minute keeps the app close. */
const REFRESH_MS = 60_000;

/**
 * Whether an admin has shut the web app down and which modules are switched off. Until the
 * answer arrives, or if it cannot be read, everything counts as open: the API refuses what
 * is closed either way, and a failed check must never lock people out.
 */
export function useAppAccess() {
  const { data } = useQuery<AppAvailability>({
    queryKey: [APP_ACCESS_KEY],
    queryFn: appAccess.get,
    staleTime: 30_000,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });

  // Hash set: O(1) per module check.
  const disabled = useMemo(() => new Set(data?.disabledModules ?? []), [data]);
  const isModuleOn = useCallback((module: AppModuleKey) => !disabled.has(module), [disabled]);

  return {
    available: data?.available ?? true,
    notice: data?.notice ?? null,
    isModuleOn,
  };
}
