import { z } from "zod";
import { checkPassword } from "../../../../../bin/password.mjs";
import { decoyHash, endSessions, forgetCookie, requireAdmin, signIn } from "@/server/admin-auth";
import { ipOf } from "@/server/client";
import { db } from "@/server/db";
import { HttpError, readJson, route } from "@/server/http";
import { clearRateLimit, rateLimit } from "@/server/rate-limit";

const Body = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) });

const QUARTER = 15 * 60_000;
const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

/** Sign in. */
export const POST = route(async (request: Request) => {
  const { email, password } = await readJson(request, Body);
  const key = `login:${ipOf(request)}`;
  rateLimit(key, 10, QUARTER, TOO_MANY);
  rateLimit("login", 200, QUARTER, TOO_MANY); // guesses spread over many addresses

  const admin = await db.admin.findUnique({ where: { email } });
  const right = await checkPassword(password, admin?.passwordHash ?? (await decoyHash()));
  if (!admin || !right) throw new HttpError(401, "That email and password don't match.");
  clearRateLimit(key);
  await signIn(request, admin.id);
  return Response.json({ ok: true });
});

/** Sign out. */
export const DELETE = route(async (request: Request) => {
  const session = await requireAdmin(request);
  await endSessions({ only: session.id });
  await forgetCookie();
  return Response.json({ ok: true });
});
