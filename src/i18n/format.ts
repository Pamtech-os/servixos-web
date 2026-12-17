'use client';

import { useMemo } from 'react';
import { useI18n } from './I18nProvider';

/**
 * Locale-aware formatting from the browser's Intl, so dates and relative times
 * follow the user's language without any dictionary entries.
 */
export function useFormat() {
  const { language } = useI18n();
  return useMemo(() => {
    const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'narrow' });
    const month = new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' });
    return {
      /** "just now", "5 min ago", "3 h ago", "2 days ago" — in the user's language. */
      relativeTime(timestamp: string | Date): string {
        const minutes = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000);
        if (minutes < 1) return relative.format(0, 'second');
        if (minutes < 60) return relative.format(-minutes, 'minute');
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return relative.format(-hours, 'hour');
        return relative.format(-Math.floor(hours / 24), 'day');
      },
      /** Short month name for a "YYYY-MM" key. */
      monthOf(monthKey: string): string {
        const [year, m] = monthKey.split('-').map(Number);
        return month.format(new Date(Date.UTC(year, m - 1, 1)));
      },
    };
  }, [language]);
}
