import { db } from "@/server/db";
import { HttpError, route } from "@/server/http";
import { requireMember } from "@/server/session";
import { voiceResponse } from "@/server/voice";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string; id: string }> };

/** Plays a voice message, as often as people like. It stays on the server until the room is deleted. */
export const GET = route(async (request: Request, { params }: Context) => {
  const { code, id } = await params;
  const { room } = await requireMember(code);
  const voice = await db.voice.findFirst({ where: { id, roomId: room.id, removedAt: null } });
  const response = voice && (await voiceResponse(request, voice));
  if (!response) throw new HttpError(410, "This voice message is no longer on the server.");
  return response;
});
