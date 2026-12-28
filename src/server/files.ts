import "server-only";
import { Readable } from "node:stream";
import type { SharedFile } from "@/generated/prisma/client";
import { publish } from "./bus";
import { db } from "./db";
import { deleteStored, openStored } from "./storage";
import { fileView } from "./views";

/**
 * Takes a file off the server and tells the room why. The status check is part of the
 * update, so if a download and the 5 minute limit race, only one of them does the work.
 */
export async function removeFile(file: SharedFile, reason: "DOWNLOADED" | "EXPIRED", takenBy?: string): Promise<boolean> {
  const { count } = await db.sharedFile.updateMany({
    where: { id: file.id, status: "AVAILABLE" },
    data: { status: reason, removedAt: new Date(), takenBy },
  });
  if (count === 0) return false;
  await deleteStored(file.roomId, file.storageKey);
  publish(file.roomId, { type: "file", file: { ...fileView(file), status: reason, takenBy: takenBy ?? null } });
  return true;
}

/** Streams a stored file as a download, or returns null if it's gone from the disk. */
export async function fileResponse(file: SharedFile) {
  // Open it before answering. Once open, a delete can't cut this download short.
  const handle = await openStored(file.roomId, file.storageKey);
  if (!handle) return null;
  return new Response(Readable.toWeb(handle.createReadStream()) as ReadableStream, {
    headers: {
      // Always a plain download, so an uploaded HTML file can never run on this site.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
      "Content-Length": String(file.size),
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
