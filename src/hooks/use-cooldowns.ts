'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Per-key cooldown timers (e.g. one per request). Lookups are O(1); a single 1 s ticker runs
 * only while at least one cooldown is active.
 */
export function useCooldowns(durationMs: number) {
  const [until, setUntil] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());

  const hasActive = Object.values(until).some((t) => t > now);

  useEffect(() => {
    if (!hasActive) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActive]);

  const start = useCallback(
    (key: string) => {
      const t = Date.now();
      setNow(t);
      setUntil((prev) => ({ ...prev, [key]: t + durationMs }));
    },
    [durationMs]
  );

  /** Whole seconds left for `key`, 0 when free. */
  const remaining = useCallback(
    (key: string) => Math.max(0, Math.ceil(((until[key] ?? 0) - now) / 1000)),
    [until, now]
  );

  return { start, remaining };
}
