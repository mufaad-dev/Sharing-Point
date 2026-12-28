import { requireAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { HttpError, route } from "@/server/http";
import { voiceResponse } from "@/server/voice";

type Context = { params: Promise<{ id: string }> };

/** Lets an admin listen to a voice message in an open room. */
export const GET = route(async (request: Request, { params }: Context) => {
  await requireAdmin(request);
  const voice = await db.voice.findFirst({ where: { id: (await params).id, removedAt: null } });
  const response = voice && (await voiceResponse(request, voice));
  if (!response) throw new HttpError(410, "This voice message is no longer on the server.");
  return response;
});
