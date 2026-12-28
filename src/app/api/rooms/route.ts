import { z } from "zod";
import { MAX_NAME } from "@/lib/types";
import { bus } from "@/server/bus";
import { verifyCaptcha } from "@/server/captcha";
import { readJson, route } from "@/server/http";
import { createRoom } from "@/server/rooms";
import { createParticipant } from "@/server/session";

const Body = z.object({
  captcha: z.string().min(1, "Tick the reCAPTCHA box first.").max(10_000),
  name: z.string().trim().max(MAX_NAME).optional(),
});

/** Opens a sharing point. No verified reCAPTCHA, no room. */
export const POST = route(async (request: Request) => {
  const { captcha, name } = await readJson(request, Body);
  await verifyCaptcha(captcha);
  const room = await createRoom();
  await createParticipant(request, room, { name: name || "Host", isOwner: true });
  bus.changed(room.id);
  return Response.json({ code: room.code }, { status: 201 });
});
