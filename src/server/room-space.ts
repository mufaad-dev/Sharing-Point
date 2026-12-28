import "server-only";
import { config } from "./config";
import { db } from "./db";
import { HttpError } from "./http";

const store = globalThis as unknown as { __spUploading?: Map<string, number> };
/** Bytes being uploaded right now per room, so parallel uploads can't slip past the room limit. */
const uploading: Map<string, number> = (store.__spUploading ??= new Map());

/** Runs an upload if the room still has space for it, and keeps that space taken meanwhile. */
export async function withRoomSpace<T>(roomId: string, bytes: number, upload: () => Promise<T>): Promise<T> {
  const [files, voices] = await Promise.all([
    db.sharedFile.aggregate({ where: { roomId, status: "AVAILABLE" }, _sum: { size: true } }),
    db.voice.aggregate({ where: { roomId, removedAt: null }, _sum: { size: true } }),
  ]);
  const inFlight = uploading.get(roomId) ?? 0;
  if ((files._sum.size ?? 0) + (voices._sum.size ?? 0) + inFlight + bytes > config.maxRoomBytes) {
    throw new HttpError(413, "This sharing point is holding too much right now. Wait for a file to be downloaded or to expire.");
  }

  uploading.set(roomId, inFlight + bytes);
  try {
    return await upload();
  } finally {
    const left = (uploading.get(roomId) ?? 0) - bytes;
    if (left > 0) uploading.set(roomId, left);
    else uploading.delete(roomId);
  }
}
