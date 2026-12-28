import { closedError, route } from "@/server/http";
import { findOpenRoom } from "@/server/rooms";

type Context = { params: Promise<{ code: string }> };

/** Is this room still open? */
export const GET = route(async (_request: Request, { params }: Context) => {
  const room = await findOpenRoom((await params).code);
  if (!room) throw closedError();
  return Response.json({ expiresAt: room.expiresAt.getTime(), now: Date.now() });
});
