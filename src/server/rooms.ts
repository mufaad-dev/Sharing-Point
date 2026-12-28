import "server-only";
import { makeRoomCode } from "@/lib/room-code";
import { publish } from "./bus";
import { config } from "./config";
import { db, flushDeleted } from "./db";
import { deleteRoomFiles } from "./storage";

export async function createRoom() {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.room.create({
        data: { code: makeRoomCode(), expiresAt: new Date(Date.now() + config.roomMs) },
      });
    } catch (error) {
      // P2002: that code is taken. Vanishingly rare, so just roll again.
      if ((error as { code?: string }).code !== "P2002" || attempt >= 5) throw error;
    }
  }
}

/** Finds a room that is still open. An expired one is deleted on the spot, cron or no cron. */
export async function findOpenRoom(code: string) {
  const room = await db.room.findUnique({ where: { code } });
  if (!room) return null;
  if (room.expiresAt.getTime() > Date.now()) return room;
  await removeExpiredRoom(room.id);
  return null;
}

/** Gives the room a fresh full period, counted from now. Fails if it has just expired. */
export async function renewRoom(roomId: string) {
  const expiresAt = new Date(Date.now() + config.roomMs);
  const { count } = await db.room.updateMany({
    where: { id: roomId, expiresAt: { gt: new Date() } },
    data: { expiresAt },
  });
  if (count === 0) return null;
  publish(roomId, { type: "renewed", expiresAt: expiresAt.getTime(), now: Date.now() });
  return expiresAt;
}

/** Deletes a room before its time, because an admin said so. */
export async function closeRoom(roomId: string) {
  const { count } = await db.room.deleteMany({ where: { id: roomId } });
  if (count > 0) await wipe(roomId, "admin");
}

/**
 * Deletes an expired room and everything in it: chat, people, file records, and the files and voice messages on disk.
 * The expiry check is part of the delete, so a renewal at the last second wins.
 */
export async function removeExpiredRoom(roomId: string): Promise<boolean> {
  const { count } = await db.room.deleteMany({ where: { id: roomId, expiresAt: { lte: new Date() } } });
  if (count === 0) return false;
  await wipe(roomId, "expired");
  return true;
}

/** The database rows are gone already. This tells people, then clears the disk. */
async function wipe(roomId: string, reason: "expired" | "admin") {
  publish(roomId, { type: "closed", reason });
  await deleteRoomFiles(roomId);
  await flushDeleted();
}
