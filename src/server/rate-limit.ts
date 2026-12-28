import "server-only";
import { HttpError } from "./http";

const store = globalThis as unknown as { __spHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (store.__spHits ??= new Map());

/** Allows `max` calls per `windowMs` for a key, then answers 429. */
export function rateLimit(key: string, max: number, windowMs: number, message = "That's a lot at once. Wait a few seconds and try again.") {
  const now = Date.now();
  if (hits.size > 5_000) {
    for (const [k, times] of hits) if ((times.at(-1) ?? 0) < now - 15 * 60_000) hits.delete(k);
  }
  const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
  if (recent.length >= max) throw new HttpError(429, message);
  recent.push(now);
  hits.set(key, recent);
}

export const clearRateLimit = (key: string) => void hits.delete(key);
