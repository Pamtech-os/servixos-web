import type { useRouter } from 'next/navigation';

export const OPEN_SETTINGS_TAB_EVENT = 'servixos:open-settings-tab';

/**
 * Opens a Settings tab. On /settings the page is already mounted and only reads its `?tab=`
 * link on mount, so it is told directly through a window event instead.
 */
export function openSettingsTab(router: ReturnType<typeof useRouter>, tab: string) {
  if (window.location.pathname === '/settings') {
    window.dispatchEvent(new CustomEvent<string>(OPEN_SETTINGS_TAB_EVENT, { detail: tab }));
  } else {
    router.push(`/settings?tab=${encodeURIComponent(tab)}`);
  }
}
