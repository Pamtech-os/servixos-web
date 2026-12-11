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

// A UTC instant shown on the viewer's own clock, e.g. when a team chat message was sent.
export const formatLocalTime = (value?: string | null) => formatInTimeZone('time', value);

interface WorkedTimeSource {
  clockInAt: string;
  clockOutAt?: string | null;
  breakMinutes: number;
  totalHours?: number;
}

// Seconds actually worked. Clock-in and clock-out share one storage convention, so their
// difference is exact; the stored `totalHours` is rounded to 0.01h (36s) and is only a fallback.
function workedSeconds(record: WorkedTimeSource): number | null {
  if (record.clockOutAt) {
    const elapsedMs = new Date(record.clockOutAt).getTime() - new Date(record.clockInAt).getTime();
    if (!Number.isNaN(elapsedMs)) {
      return Math.max(0, Math.floor(elapsedMs / 1000) - (record.breakMinutes ?? 0) * 60);
    }
  }
  return record.totalHours != null ? Math.round(record.totalHours * 3600) : null;
}

// Readable worked time instead of decimal hours: "2m 10s" under an hour, "8h 5m" from an hour up.
export function formatWorkedDuration(record: WorkedTimeSource): string | null {
  const total = workedSeconds(record);
  if (total == null) return null;

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  return `${seconds}s`;
}
