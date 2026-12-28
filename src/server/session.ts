import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { ipOf, isHttps } from "./client";
import { db } from "./db";
import { closedError, HttpError } from "./http";
import { findOpenRoom } from "./rooms";

/**
 * Visitors have no accounts. Each person in a room holds a random token in an httpOnly
 * cookie named after that room, and the database only stores its hash.
 */
export const cookieName = (code: string) => `sp_${code}`;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const removedError = () => new HttpError(403, "An admin removed you from this sharing point.");

export async function createParticipant(request: Request, room: { id: string; code: string }, data: { name: string; isOwner: boolean }) {
  const token = randomBytes(32).toString("base64url");
  const person = await db.participant.create({
    data: {
      ...data,
      roomId: room.id,
      tokenHash: hashToken(token),
      ip: ipOf(request),
      userAgent: (request.headers.get("user-agent") ?? "").slice(0, 300),
    },
  });
  (await cookies()).set(cookieName(room.code), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return person;
}

/** Includes people an admin removed, so callers can tell "never joined" from "not welcome". */
export async function participantByToken(roomId: string, token: string | undefined) {
  if (!token) return null;
  return db.participant.findFirst({ where: { tokenHash: hashToken(token), roomId } });
}

export async function currentParticipant(room: { id: string; code: string }) {
  return participantByToken(room.id, (await cookies()).get(cookieName(room.code))?.value);
}

/** The room and the person asking, or an error if either isn't valid. */
export async function requireMember(code: string, token?: string) {
  const room = await findOpenRoom(code);
  if (!room) throw closedError();
  const me = token === undefined ? await currentParticipant(room) : await participantByToken(room.id, token);
  if (!me) throw new HttpError(401, "Join this sharing point first.");
  if (me.removedAt) throw removedError();
  return { room, me };
}
