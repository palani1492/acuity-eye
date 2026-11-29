/**
 * In-memory limits for the paid speech API: per-IP per hour, plus a global daily cap.
 * Memory only: a restart resets counts, which is fine for a demo Space.
 * @param {{ perHour?: number, dailyCap?: number, now?: () => number }} [o]
 */
export function createGuard({ perHour = 30, dailyCap = 500, now = Date.now } = {}) {
  /** @type {Map<string, number[]>} */
  const hits = new Map();
  let day = dayOf(now());
  let today = 0;

  function dayOf(ms) {
    // IST day boundary (UTC+5:30), so the cap resets at Indian midnight.
    return Math.floor((ms + 19_800_000) / 86_400_000);
  }

  return {
    /** @param {string} ip @returns {'ok' | 'ip_limit' | 'daily_cap'} */
    check(ip) {
      const t = now();
      if (dayOf(t) !== day) {
        day = dayOf(t);
        today = 0;
      }
      if (today >= dailyCap) return 'daily_cap';
      const recent = (hits.get(ip) ?? []).filter((x) => t - x < 3_600_000);
      if (recent.length >= perHour) {
        hits.set(ip, recent);
        return 'ip_limit';
      }
      recent.push(t);
      hits.set(ip, recent);
      today++;
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < 3_600_000)) hits.delete(k);
      return 'ok';
    },
    counts() {
      return { today, dailyCap, ips: hits.size };
    },
  };
}
