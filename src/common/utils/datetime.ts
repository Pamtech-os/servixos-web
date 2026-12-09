// Some backend timestamps include a trailing "Z" even though the value is already
// in business local time. Remove the marker so JavaScript doesn't apply timezone conversion.
export function parseBusinessLocalDateTime(value?: string | null): Date | null {
  if (!value) return null;
  const normalized = value.endsWith('Z') ? value.slice(0, -1) : value;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Hash map of formatters keyed by "kind|timezone": Intl.DateTimeFormat is costly to build,
// and a chat re-renders every message on each update, so each pair is built once (O(1) reuse).
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(kind: 'time' | 'date', timeZone?: string): Intl.DateTimeFormat {
  const key = `${kind}|${timeZone ?? ''}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions =
      kind === 'time' ? { hour: 'numeric', minute: '2-digit', hour12: true } : {};
    try {
      formatter = new Intl.DateTimeFormat(kind === 'time' ? 'en-US' : undefined, {
        ...options,
        timeZone,
      });
    } catch {
      // An unknown IANA name throws; fall back to the viewer's own timezone.
      formatter = new Intl.DateTimeFormat(kind === 'time' ? 'en-US' : undefined, options);
    }
    formatterCache.set(key, formatter);
  }
  return formatter;
}

function formatInTimeZone(
  kind: 'time' | 'date',
  value: string | null | undefined,
  timeZone?: string
): string {
  if (!value) return '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : getFormatter(kind, timeZone).format(parsed);
}

// The business operates on its own clock: show a UTC instant as the time in the business's
// timezone, wherever the viewer is. Without a timezone (still loading) the viewer's is used.
export const formatBusinessTime = (value?: string | null, timeZone?: string) =>
  formatInTimeZone('time', value, timeZone);

export const formatBusinessDate = (value?: string | null, timeZone?: string) =>
  formatInTimeZone('date', value, timeZone);
