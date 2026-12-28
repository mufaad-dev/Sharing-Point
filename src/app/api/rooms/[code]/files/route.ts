import { publish } from "@/server/bus";
import { config } from "@/server/config";
import { db } from "@/server/db";
import { closedError, HttpError, route } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { findOpenRoom } from "@/server/rooms";
import { requireMember } from "@/server/session";
import { deleteStored, saveUpload } from "@/server/storage";
import { messageView } from "@/server/views";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

const store = globalThis as unknown as { __spUploading?: Map<string, number> };
/** Bytes being uploaded right now per room, so parallel uploads can't slip past the room limit. */
const uploading: Map<string, number> = (store.__spUploading ??= new Map());

function readName(request: Request) {
  let name = "";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    // Falls through to the error below.
  }
  // Keep the last path part, and drop control and text-direction characters that can disguise an extension.
  name = (name.split(/[/\\]/).pop() ?? "").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
  if (!name || name === "." || name === "..") throw new HttpError(400, "That file has no usable name.");
  return name.length > 200 ? name.slice(0, 150) + name.slice(-50) : name;
}

function readMime(request: Request) {
  const mime = (request.headers.get("x-file-type") ?? "").toLowerCase();
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime) && mime.length <= 100 ? mime : "application/octet-stream";
}

/**
 * The request body is the raw file, with its name and type in headers. That lets it
 * stream straight to disk instead of being parsed as a form in memory.
 */
export const POST = route(async (request: Request, { params }: Context) => {
  const { code } = await params;
  const { room, me } = await requireMember(code);
  rateLimit(`file:${me.id}`, 30, 60_000);

  const name = readName(request);
  const mime = readMime(request);
  const declared = Number(request.headers.get("content-length"));
  if (!request.body || !Number.isInteger(declared) || declared <= 0) throw new HttpError(400, "That file is empty.");
  const maxMb = Math.floor(config.maxFileBytes / 1024 / 1024);
  if (declared > config.maxFileBytes) throw new HttpError(413, `Files can be up to ${maxMb} MB.`);

  const held = await db.sharedFile.aggregate({ where: { roomId: room.id, status: "AVAILABLE" }, _sum: { size: true } });
  const inFlight = uploading.get(room.id) ?? 0;
  if ((held._sum.size ?? 0) + inFlight + declared > config.maxRoomBytes) {
    throw new HttpError(413, "This sharing point is holding too much right now. Wait for a file to be downloaded or to expire.");
  }

  uploading.set(room.id, inFlight + declared);
  let saved: Awaited<ReturnType<typeof saveUpload>>;
  try {
    saved = await saveUpload(room.id, request.body, declared);
  } finally {
    const left = (uploading.get(room.id) ?? 0) - declared;
    if (left > 0) uploading.set(room.id, left);
    else uploading.delete(room.id);
  }

  try {
    if (saved.size !== declared) throw new HttpError(400, "The upload was cut off. Send it again.");
    if (!(await findOpenRoom(code))) throw closedError();

    // The 5 minutes start here, once the whole file has arrived.
    const message = await db.message.create({
      data: {
        roomId: room.id,
        authorId: me.id,
        kind: "FILE",
        file: {
          create: {
            roomId: room.id,
            name,
            mime,
            size: saved.size,
            sha256: saved.sha256,
            storageKey: saved.key,
            expiresAt: new Date(Date.now() + config.fileMs),
          },
        },
      },
      include: { author: { select: { name: true } }, file: true },
    });
    const view = messageView(message);
    publish(room.id, { type: "message", message: view });
    return Response.json(view, { status: 201 });
  } catch (error) {
    await deleteStored(room.id, saved.key);
    throw error;
  }
});
