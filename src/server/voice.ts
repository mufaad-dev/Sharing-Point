import "server-only";
import { Readable } from "node:stream";
import type { Voice } from "@/generated/prisma/client";
import { publish } from "./bus";
import { db } from "./db";
import { deleteStored, openStored } from "./storage";
import { voiceView } from "./views";

const EXTENSIONS: Record<string, string> = { "audio/mp4": "m4a", "audio/webm": "webm", "audio/ogg": "ogg" };

/** Deletes the recording, because its time is up or an admin said so. The chat keeps a line in its place. */
export async function removeVoice(voice: Voice): Promise<boolean> {
  const removedAt = new Date();
  const { count } = await db.voice.updateMany({ where: { id: voice.id, removedAt: null }, data: { removedAt } });
  if (count === 0) return false;
  await deleteStored(voice.roomId, voice.storageKey);
  publish(voice.roomId, { type: "voice", voice: voiceView({ ...voice, removedAt }) });
  return true;
}

/**
 * Streams a voice message to an audio player, or returns null if it's gone from the disk.
 * iPhones only play sound from a server that can send any part of it, so this handles ranges.
 */
export async function voiceResponse(request: Request, voice: Voice) {
  const handle = await openStored(voice.roomId, voice.storageKey);
  if (!handle) return null;
  const range = rangeOf(request.headers.get("range"), voice.size);
  const headers: Record<string, string> = {
    // Set by the server from the bytes, so nothing uploaded here can ever open as a page.
    "Content-Type": voice.mime,
    "Content-Disposition": `inline; filename="voice-message.${EXTENSIONS[voice.mime]}"`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  };
  if (range === "outside") {
    await handle.close();
    return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${voice.size}` } });
  }
  const { start, end } = range ?? { start: 0, end: voice.size - 1 };
  headers["Content-Length"] = String(end - start + 1);
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${voice.size}`;
  return new Response(Readable.toWeb(handle.createReadStream({ start, end })) as ReadableStream, { status: range ? 206 : 200, headers });
}

/** One range, as audio players ask for it. Anything else gets the whole file, which is always a valid answer. */
function rangeOf(header: string | null, size: number): { start: number; end: number } | "outside" | null {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? "") ?? [];
  if (!from && !to) return null;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (start >= size || (from && to && Number(to) < start)) return "outside";
  return { start, end };
}
