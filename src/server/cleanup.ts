import "server-only";
import { db } from "./db";
import { removeFile } from "./files";
import { removeExpiredRoom } from "./rooms";
import { deleteOrphans } from "./storage";

export async function cleanFiles() {
  const due = await db.sharedFile.findMany({ where: { status: "AVAILABLE", expiresAt: { lte: new Date() } } });
  let filesRemoved = 0;
  for (const file of due) if (await removeFile(file, "EXPIRED")) filesRemoved++;
  return { filesRemoved };
}

export async function cleanRooms() {
  const due = await db.room.findMany({ where: { expiresAt: { lte: new Date() } }, select: { id: true } });
  let roomsRemoved = 0;
  for (const room of due) if (await removeExpiredRoom(room.id)) roomsRemoved++;
  await db.adminSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return { roomsRemoved };
}

export async function cleanOrphans() {
  const [rooms, files, voices] = await Promise.all([
    // Voice messages have no time limit of their own. They're only strays once their room is gone.
    db.room.findMany({ select: { id: true } }),
    db.sharedFile.findMany({ where: { status: "AVAILABLE" }, select: { roomId: true, storageKey: true } }),
    db.voice.findMany({ where: { removedAt: null }, select: { roomId: true, storageKey: true } }),
  ]);
  const roomIds = new Set(rooms.map((r) => r.id));
  const wanted = new Set([...files, ...voices].map((f) => `${f.roomId}/${f.storageKey}`));
  return {
    orphansRemoved: await deleteOrphans(
      (roomId, key) => wanted.has(`${roomId}/${key}`),
      (id) => roomIds.has(id),
    ),
  };
}

export async function cleanAll() {
  return { ...(await cleanFiles()), ...(await cleanRooms()), ...(await cleanOrphans()) };
}

const SWEEP_EVERY = 5_000;

/**
 * Cron can only run once a minute, which would leave a 5 minute file around for up to 6.
 * So the server also sweeps itself every few seconds, and cron covers it if this stops.
 */
export async function startSweeper() {
  await cleanAll();

  const store = globalThis as unknown as { __spSweeper?: NodeJS.Timeout };
  clearInterval(store.__spSweeper);
  let busy = false;
  store.__spSweeper = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await cleanFiles();
      await cleanRooms();
    } catch (error) {
      console.error("[sweeper]", error);
    } finally {
      busy = false;
    }
  }, SWEEP_EVERY);
  store.__spSweeper.unref();
}
