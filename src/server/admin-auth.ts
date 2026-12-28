import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { hashPassword } from "../../bin/password.mjs";
import { isHttps } from "./client";
import { db } from "./db";
import { splitHost } from "./host";
import { HttpError } from "./http";
import { signOutSockets } from "./realtime";
import { hashToken } from "./session";

const COOKIE = "sp_admin";
const DAYS = 7;

export async function signIn(request: Request, adminId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.adminSession.create({
    data: { adminId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + DAYS * 86_400_000) },
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge: DAYS * 86_400,
  });
}

export async function sessionByToken(token: string | undefined) {
  if (!token) return null;
  return db.adminSession.findFirst({ where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } }, include: { admin: true } });
}

export const currentSession = async () => sessionByToken((await cookies()).get(COOKIE)?.value);

export async function requireAdmin(request: Request) {
  // The cookie is only sent along by our own pages. This also stops a stray form on another site.
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.hostname !== splitHost(request.headers.get("host") ?? "")[0]) throw new HttpError(403, "This request came from another site.");
  const session = await currentSession();
  if (!session) throw new HttpError(401, "Your session has ended. Sign in again.");
  return session;
}

/** Signs out one session, or everyone except the one given. */
export async function endSessions(which: { only: string } | { except: string }) {
  const where = "only" in which ? { id: which.only } : { id: { not: which.except } };
  const sessions = await db.adminSession.findMany({ where, select: { id: true } });
  await db.adminSession.deleteMany({ where });
  signOutSockets(sessions.map((s) => s.id));
}

export const forgetCookie = async () => (await cookies()).delete(COOKIE);

/** Compared against when the email is unknown, so a wrong email takes as long as a wrong password. */
let decoy: Promise<string> | undefined;
export const decoyHash = () => (decoy ??= hashPassword(randomBytes(16).toString("hex")));
