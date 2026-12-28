import { z } from "zod";
import { MAX_NAME } from "@/lib/types";
import { publish } from "@/server/bus";
import { config } from "@/server/config";
import { db } from "@/server/db";
import { closedError, HttpError, readJson, route } from "@/server/http";
import { findOpenRoom } from "@/server/rooms";
import { createParticipant, currentParticipant, removedError } from "@/server/session";
import { peopleView } from "@/server/views";

type Context = { params: Promise<{ code: string }> };

const Body = z.object({
  name: z.string().trim().min(1, "Enter a name so others know who's here.").max(MAX_NAME, `Keep the name under ${MAX_NAME} characters.`),
});

export const POST = route(async (request: Request, { params }: Context) => {
  const { name } = await readJson(request, Body);
  const room = await findOpenRoom((await params).code);
  if (!room) throw closedError();

  let me = await currentParticipant(room);
  if (me?.removedAt) throw removedError();
  if (!me) {
    if ((await db.participant.count({ where: { roomId: room.id, removedAt: null } })) >= config.maxPeople) {
      throw new HttpError(403, "This sharing point is full.");
    }
    me = await createParticipant(request, room, { name, isOwner: false });
    publish(room.id, { type: "people", people: await peopleView(room.id) });
  }
  return Response.json({ id: me.id, name: me.name, isOwner: me.isOwner }, { status: 201 });
});
