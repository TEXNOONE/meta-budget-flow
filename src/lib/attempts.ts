/** Slows down password guessing: after `max` failures a key is locked until the window passes. Kept in memory (one server process). */
export function attempts(max = 8, windowMs = 15 * 60e3) {
  const log = new Map<string, { n: number; until: number }>();
  const live = (k: string, now: number) => { const v = log.get(k); if (v && v.until <= now) { log.delete(k); return undefined; } return v; };
  return {
    locked: (k: string, now = Date.now()) => (live(k, now)?.n ?? 0) >= max,
    fail: (k: string, now = Date.now()) => {
      if (log.size > 5000) for (const key of [...log.keys()]) live(key, now);
      const v = live(k, now); log.set(k, { n: (v?.n ?? 0) + 1, until: v?.until ?? now + windowMs });
    },
    ok: (k: string) => { log.delete(k); },
  };
}
