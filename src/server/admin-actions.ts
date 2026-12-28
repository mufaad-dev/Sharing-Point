import "server-only";
import { z } from "zod";
import type { AdminAction } from "@/lib/types";
import { publish } from "./bus";
import { db } from "./db";
import { removeFile, removeReceivedFiles } from "./files";
import { HttpError } from "./http";
import { closeRoom, renewRoom } from "./rooms";
import { peopleView } from "./views";
import { removeVoice } from "./voice";

const id = z.string().min(1).max(64);
const Action = z.discriminatedUnion("do", [
  z.object({ do: z.literal("close-room"), roomId: id }),
  z.object({ do: z.literal("renew-room"), roomId: id }),
  z.object({ do: z.literal("remove-person"), roomId: id, personId: id }),
  z.object({ do: z.literal("delete-file"), roomId: id, fileId: id }),
  z.object({ do: z.literal("delete-voice"), roomId: id, voiceId: id }),
]) satisfies z.ZodType<AdminAction>;

/** What an admin can do to a room. The caller has already checked that this is an admin. */
export async function runAction(input: unknown): Promise<null> {
  const parsed = Action.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "Invalid request.");
  const action = parsed.data;
  const { roomId } = action;

  switch (action.do) {
    case "close-room":
      await closeRoom(roomId);
      break;
    case "renew-room":
      if (!(await renewRoom(roomId))) throw new HttpError(410, "This room has already closed.");
      break;
    case "remove-person": {
      const { count } = await db.participant.updateMany({
        where: { id: action.personId, roomId, removedAt: null },
        data: { removedAt: new Date() },
      });
      if (count) {
        publish(roomId, { type: "removed" }, action.personId);
        publish(roomId, { type: "people", people: await peopleView(roomId) });
        await removeReceivedFiles({ roomId }); // They may have been the last one a file was waiting for.
      }
      break;
    }
    case "delete-file": {
      const file = await db.sharedFile.findFirst({ where: { id: action.fileId, roomId } });
      if (file) await removeFile(file, "EXPIRED");
      break;
    }
    case "delete-voice": {
      const voice = await db.voice.findFirst({ where: { id: action.voiceId, roomId } });
      if (voice) await removeVoice(voice);
      break;
    }
  }
  return null;
}
