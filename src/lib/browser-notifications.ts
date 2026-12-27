const STORAGE_KEY = 'servixos:browser-notifications';
const CHANGE_EVENT = 'servixos:browser-notifications-change';

export function browserNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** On when the browser allows it and this device has not turned it off. */
export function getBrowserNotificationsEnabled(): boolean {
  if (!browserNotificationsSupported()) return false;
  return Notification.permission === 'granted' && localStorage.getItem(STORAGE_KEY) !== 'off';
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  return browserNotificationsSupported() ? Notification.permission : 'unsupported';
}

/** Asks the browser for permission (it must run inside a click) and turns them on if granted. */
export async function enableBrowserNotifications(): Promise<boolean> {
  if (!browserNotificationsSupported()) return false;
  const permission = await Notification.requestPermission();
  if (permission === 'granted') localStorage.setItem(STORAGE_KEY, 'on');
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return permission === 'granted';
}

export function disableBrowserNotifications(): void {
  localStorage.setItem(STORAGE_KEY, 'off');
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeBrowserNotifications(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * A system notification, only while this tab is in the background: in front, the in-app
 * pop-up already shows it. Nothing arrives once every tab is closed (email covers that).
 */
export function showBrowserNotification(input: {
  title: string;
  body: string;
  /** Same tag replaces the previous notification instead of stacking. */
  tag: string;
  onClick?: () => void;
}): void {
  if (!getBrowserNotificationsEnabled() || document.visibilityState !== 'hidden') return;
  try {
    const notification = new Notification(input.title, {
      body: input.body,
      tag: input.tag,
      icon: '/favicon.ico',
    });
    notification.onclick = () => {
      window.focus();
      input.onClick?.();
      notification.close();
    };
  } catch {
    // Some mobile browsers expose Notification but only allow it from a service worker.
  }
}
