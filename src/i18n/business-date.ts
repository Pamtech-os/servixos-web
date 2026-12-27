import { currentLanguage } from './I18nProvider';

const OPTIONS: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

/** "15 Jan 2027" in the app language, in the business's timezone when known so dates match its calendar. */
export function formatBusinessDate(iso: string, timeZone?: string): string {
  try {
    return new Date(iso).toLocaleDateString(currentLanguage(), { ...OPTIONS, timeZone });
  } catch {
    // Unknown IANA zone: fall back to the viewer's own.
    return new Date(iso).toLocaleDateString(currentLanguage(), OPTIONS);
  }
}
