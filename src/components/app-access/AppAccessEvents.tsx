'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getApiErrorDetails } from '@/common/network/http-client';
import { apiEvents } from '@/lib/api-events';
import type { AppAvailability } from '@/lib/api/app-access';
import { APP_ACCESS_KEY } from '@/hooks/queries/use-app-access';

/**
 * A request refused by an admin switch updates the app at once instead of waiting for the next
 * check: a shut-down app shows its notice, and a module switched off leaves the menu.
 */
export default function AppAccessEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const offApp = apiEvents.on('APP_UNAVAILABLE', (error) => {
      const notice = getApiErrorDetails<{ notice?: unknown }>(error)?.notice;
      queryClient.setQueryData<AppAvailability>([APP_ACCESS_KEY], {
        available: false,
        notice: typeof notice === 'string' ? notice : null,
        disabledModules: [],
      });
    });
    const offModule = apiEvents.on('MODULE_DISABLED', () => {
      void queryClient.invalidateQueries({ queryKey: [APP_ACCESS_KEY] });
    });
    return () => {
      offApp();
      offModule();
    };
  }, [queryClient]);

  return null;
}
