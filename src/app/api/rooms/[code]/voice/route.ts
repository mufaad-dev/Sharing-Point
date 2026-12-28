import { MAX_VOICE_BYTES, MAX_VOICE_MS } from "@/lib/types";
import { publish } from "@/server/bus";
import { config } from "@/server/config";
import { db } from "@/server/db";
import { closedError, HttpError, route } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { inspectRecording } from "@/server/recording";
import { withRoomSpace } from "@/server/room-space";
import { findOpenRoom } from "@/server/rooms";
import { requireMember } from "@/server/session";
import { deleteStored, readStored, saveUpload } from "@/server/storage";
import { MESSAGE_PARTS, messageView } from "@/server/views";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

/** Recorders stop a moment after they're told to, so a full 3 minutes comes out slightly longer. */
const TOLERANCE_MS = 3_000;

/** The body is the recording. Its length, its loudness for the player and the resend number are in headers. */
export const POST = route(async (request: Request, { params }: Context) => {
  const { code } = await params;
  const { room, me } = await requireMember(code);

  const nonce = request.headers.get("x-voice-nonce") ?? "";
  const levels = request.headers.get("x-voice-levels") ?? "";
  const claimedMs = Number(request.headers.get("x-voice-length"));
  if (!/^[a-z0-9]{8,64}$/.test(nonce) || !/^[0-9a-f]{0,64}$/.test(levels) || !(claimedMs > 0)) throw new HttpError(400, "Invalid request.");

  // A resend after a lost reply: hand back the one that was stored the first time.
  const same = { authorId_nonce: { authorId: me.id, nonce } };
  const stored = await db.message.findUnique({ where: same, include: MESSAGE_PARTS });
  if (stored) return Response.json(messageView(stored), { status: 201 });
  rateLimit(`voice:${me.id}`, 20, 60_000);

  const declared = Number(request.headers.get("content-length"));
  if (!request.body || !Number.isInteger(declared) || declared <= 0) throw new HttpError(400, "That recording is empty.");
  const tooLong = new HttpError(413, `Voice messages can be up to ${MAX_VOICE_MS / 60_000} minutes.`);
  if (declared > MAX_VOICE_BYTES) throw tooLong;

  const body = request.body;
  const saved = await withRoomSpace(room.id, declared, () => saveUpload(room.id, body, declared));
  try {
    if (saved.size !== declared) throw new HttpError(400, "The upload was cut off. Send it again.");
    const recording = inspectRecording(await readStored(room.id, saved.key));
    if (!recording) throw new HttpError(415, "That isn't a recording this site can play.");
    const ms = recording.ms ?? claimedMs;
    if (ms > MAX_VOICE_MS + TOLERANCE_MS) throw tooLong;
    if (!(await findOpenRoom(code))) throw closedError();

    const message = await db.message.create({
      data: {
        roomId: room.id,
        authorId: me.id,
        kind: "VOICE",
        nonce,
        voice: {
          create: {
            roomId: room.id,
            mime: recording.mime,
            size: saved.size,
            durationMs: Math.round(Math.min(ms, MAX_VOICE_MS)),
            levels,
            storageKey: saved.key,
            expiresAt: new Date(Date.now() + config.voiceMs),
          },
        },
      },
      include: MESSAGE_PARTS,
    });
    const view = messageView(message);
    publish(room.id, { type: "message", message: view });
    return Response.json(view, { status: 201 });
  } catch (error) {
    await deleteStored(room.id, saved.key);
    throw error;
  }
});
