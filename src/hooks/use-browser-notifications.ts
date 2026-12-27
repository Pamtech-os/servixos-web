'use client';

import { useSyncExternalStore } from 'react';
import {
  disableBrowserNotifications,
  enableBrowserNotifications,
  getBrowserNotificationPermission,
  getBrowserNotificationsEnabled,
  subscribeBrowserNotifications,
} from '@/lib/browser-notifications';

/** The per-device "Desktop notifications" setting, kept in sync across components and tabs. */
export function useBrowserNotifications() {
  const enabled = useSyncExternalStore(
    subscribeBrowserNotifications,
    getBrowserNotificationsEnabled,
    () => false
  );
  const permission = useSyncExternalStore(
    subscribeBrowserNotifications,
    getBrowserNotificationPermission,
    () => 'default' as const
  );
  const setEnabled = (on: boolean) =>
    on ? enableBrowserNotifications() : Promise.resolve(disableBrowserNotifications());
  return { enabled, permission, setEnabled };
}
