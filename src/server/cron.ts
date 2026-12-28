import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { HttpError, route } from "./http";
import { settings } from "./settings";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Wraps a cleanup job as a protected URL. The secret is in the admin panel. It goes in the header
 * `Authorization: Bearer <secret>`, or in `?key=` for cron panels that only take a URL.
 */
export function cronRoute(job: () => Promise<Record<string, number>>) {
  return route(async (request: Request) => {
    const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? new URL(request.url).searchParams.get("key") ?? "";
    if (!timingSafeEqual(digest(given), digest(settings().cronSecret))) throw new HttpError(401, "Wrong cron secret.");
    return Response.json({ ok: true, ...(await job()), at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  });
}
