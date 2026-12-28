import "server-only";
import { Readable } from "node:stream";
import type { SharedFile } from "@/generated/prisma/client";
import { publish } from "./bus";
import { db } from "./db";
import { deleteStored, openStored } from "./storage";
import { FILE_PARTS, fileView } from "./views";

/** Tells the room how a file is doing: who has it, and whether it's still on the server. */
export async function announceFile(id: string) {
  const file = await db.sharedFile.findUnique({ where: { id }, include: FILE_PARTS });
  if (file) publish(file.roomId, { type: "file", file: fileView(file) });
}

/**
 * Takes a file off the server and tells the room why. The status check is part of the
 * update, so if a download and the time limit race, only one of them does the work.
 */
export async function removeFile(file: SharedFile, reason: "DOWNLOADED" | "EXPIRED"): Promise<boolean> {
  const { count } = await db.sharedFile.updateMany({
    where: { id: file.id, status: "AVAILABLE" },
    data: { status: reason, removedAt: new Date() },
  });
  if (count === 0) return false;
  await deleteStored(file.roomId, file.storageKey);
  await announceFile(file.id);
  return true;
}

/**
 * Takes files off the server once everyone else in the room has them. Someone who closed the page
 * still counts, because they can come back. Someone an admin removed doesn't.
 */
export async function removeReceivedFiles(where: { id: string } | { roomId: string }): Promise<number> {
  const files = await db.sharedFile.findMany({
    where: { ...where, status: "AVAILABLE", downloads: { some: { verifiedAt: { not: null } } } },
    include: { message: { select: { authorId: true } } },
  });
  let removed = 0;
  for (const { message, ...file } of files) {
    const waiting = await db.participant.count({
      where: {
        roomId: file.roomId,
        id: { not: message.authorId },
        removedAt: null,
        downloads: { none: { fileId: file.id, verifiedAt: { not: null } } },
      },
    });
    if (waiting === 0 && (await removeFile(file, "DOWNLOADED"))) removed++;
  }
  return removed;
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
