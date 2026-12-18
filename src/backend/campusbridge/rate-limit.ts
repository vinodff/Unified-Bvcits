// Sliding-window rate limiter (R4.2). In-memory, per process — correct for the
// single-instance deployment this project runs as. Swap the Map for Redis if
// the app is ever scaled horizontally; the interface would not change.

export interface RateLimitRule {
  /** Requests allowed per window. */
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface LimiterGlobal {
  __cbRate?: Map<string, number[]>;
}
const g = globalThis as unknown as LimiterGlobal;
const hits: Map<string, number[]> = g.__cbRate ?? (g.__cbRate = new Map());

export const RATE_LIMITS = {
  login: { limit: 5, windowMs: 60_000 },
  assistant: { limit: 20, windowMs: 60_000 },
  circularRequest: { limit: 6, windowMs: 60_000 },
  write: { limit: 30, windowMs: 60_000 },
  read: { limit: 120, windowMs: 60_000 },
  resume: { limit: 10, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export function checkRateLimit(key: string, rule: RateLimitRule, now = Date.now()): RateLimitResult {
  const windowStart = now - rule.windowMs;
  const recent = (hits.get(key) ?? []).filter((t) => t > windowStart);

  if (recent.length >= rule.limit) {
    hits.set(key, recent);
    const retryAfterMs = recent[0] + rule.windowMs - now;
    return { ok: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
  }

  recent.push(now);
  hits.set(key, recent);

  // Opportunistic cleanup so the map cannot grow without bound.
  if (hits.size > 5_000) {
    for (const [k, v] of hits) {
      if (v.every((t) => t <= windowStart)) hits.delete(k);
    }
  }
  return { ok: true, remaining: rule.limit - recent.length, retryAfterSeconds: 0 };
}

export function resetRateLimits(): void {
  hits.clear();
}
