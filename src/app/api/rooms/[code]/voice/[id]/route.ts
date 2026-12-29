import { db } from "@/server/db";
import { HttpError, route } from "@/server/http";
import { requireMember } from "@/server/session";
import { removeVoice, voiceResponse } from "@/server/voice";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string; id: string }> };

/** Plays a voice message, as often as people like until its time is up. */
export const GET = route(async (request: Request, { params }: Context) => {
  const { code, id } = await params;
  const { room } = await requireMember(code);
  const voice = await db.voice.findFirst({ where: { id, roomId: room.id, removedAt: null } });
  const expired = voice && voice.expiresAt.getTime() <= Date.now();
  if (expired) await removeVoice(voice);
  const response = voice && !expired && (await voiceResponse(request, voice));
  if (!response) throw new HttpError(410, "This voice message is no longer on the server.");
  return response;
});
