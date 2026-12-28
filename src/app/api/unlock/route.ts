import { z } from "zod";
import { checkPassword } from "../../../../bin/password.mjs";
import { ipOf } from "@/server/client";
import { HttpError, readJson, route } from "@/server/http";
import { clearRateLimit, rateLimit } from "@/server/rate-limit";
import { settings } from "@/server/settings";
import { letIn } from "@/server/site-lock";

const Body = z.object({ password: z.string().min(1, "Enter the password.").max(200) });

/** The password for the whole site, when an admin has locked it. */
export const POST = route(async (request: Request) => {
  const { password } = await readJson(request, Body);
  const { siteLocked, sitePasswordHash } = settings();
  if (!siteLocked) return Response.json({ ok: true });

  const key = `unlock:${ipOf(request)}`;
  rateLimit(key, 10, 15 * 60_000, "Too many attempts. Wait 15 minutes and try again.");
  rateLimit("unlock", 100, 60_000); // Checking a password is heavy work, so not too many at once.
  if (!(await checkPassword(password, sitePasswordHash))) throw new HttpError(403, "That's not the password.");
  clearRateLimit(key);
  await letIn(request);
  return Response.json({ ok: true });
});
