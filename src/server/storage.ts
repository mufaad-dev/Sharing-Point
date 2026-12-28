import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import { HttpError } from "./http";

/** Files live at <storage>/<roomId>/<random key>. Nothing in a path comes from the user. */
const roomDir = (roomId: string) => path.join(config.storageDir, roomId);
const filePath = (roomId: string, key: string) => path.join(roomDir(roomId), key);

const PARTIAL = ".part";

/** Streams an upload to disk, hashing as it goes. Nothing is held in memory. */
export async function saveUpload(roomId: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const key = randomUUID();
  const partial = filePath(roomId, key + PARTIAL);
  await mkdir(roomDir(roomId), { recursive: true });

  const hash = createHash("sha256");
  let size = 0;
  const handle = await open(partial, "wx");
  try {
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new HttpError(413, "That file is too big.");
      hash.update(chunk);
      await handle.writeFile(chunk);
    }
    await handle.close();
    await rename(partial, filePath(roomId, key));
  } catch (error) {
    await handle.close().catch(() => {});
    await unlink(partial).catch(() => {});
    throw error;
  }
  return { key, size, sha256: hash.digest("hex") };
}

/** Opens a stored file, or returns null if it's gone. */
export async function openStored(roomId: string, key: string) {
  try {
    return await open(filePath(roomId, key), "r");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** A whole file in memory, for the small ones that have to be looked into. */
export const readStored = (roomId: string, key: string) => readFile(filePath(roomId, key));

/** Deleting something that's already gone counts as success. */
export async function deleteStored(roomId: string, key: string) {
  await rm(filePath(roomId, key), { force: true });
}

export async function deleteRoomFiles(roomId: string) {
  await rm(roomDir(roomId), { recursive: true, force: true });
}

/**
 * Safety net: removes anything on disk the database doesn't list as available,
 * for example after a crash halfway through an upload or a delete.
 */
export async function deleteOrphans(isWanted: (roomId: string, key: string) => boolean, roomExists: (id: string) => boolean) {
  let removed = 0;
  const rooms = await readdir(config.storageDir, { withFileTypes: true }).catch(() => []);
  for (const room of rooms) {
    if (!room.isDirectory()) continue;
    if (!roomExists(room.name)) {
      removed += (await readdir(roomDir(room.name)).catch(() => [])).length;
      await deleteRoomFiles(room.name);
      continue;
    }
    for (const name of await readdir(roomDir(room.name)).catch(() => [])) {
      if (isWanted(room.name, name)) continue;
      const info = await stat(filePath(room.name, name)).catch(() => null);
      // Written to in the last two minutes: probably an upload still in progress.
      if (!info || Date.now() - info.mtimeMs < 120_000) continue;
      await deleteStored(room.name, name);
      removed++;
    }
  }
  return removed;
}
