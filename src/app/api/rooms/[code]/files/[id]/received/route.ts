import { z } from "zod";
import { db } from "@/server/db";
import { announceFile, removeReceivedFiles } from "@/server/files";
import { HttpError, readJson, route } from "@/server/http";
import { requireMember } from "@/server/session";

type Context = { params: Promise<{ code: string; id: string }> };

const Body = z.object({ sha256: z.string().regex(/^[0-9a-f]{64}$/, "Invalid checksum.") });

/**
 * The receiver's browser calls this after saving the file, with the checksum of the bytes
 * it saved. They count as having the file only if that matches what was uploaded. Once everyone
 * but the sender has it, it's deleted. Until then it stays for the others, or until its time is up.
 */
export const POST = route(async (request: Request, { params }: Context) => {
  const { sha256 } = await readJson(request, Body);
  const { code, id } = await params;
  const { room, me } = await requireMember(code);

  const file = await db.sharedFile.findFirst({
    where: { id, roomId: room.id },
    include: { message: { select: { authorId: true } }, downloads: { where: { participantId: me.id } } },
  });
  if (!file) throw new HttpError(404, "No such file here.");
  const [download] = file.downloads;
  if (!download) throw new HttpError(409, "This file hasn't been downloaded from here yet.");
  if (sha256 !== file.sha256) {
    throw new HttpError(409, "The file didn't arrive intact, so it's still on the server. Download it again.");
  }
  // Fetching your own file back doesn't count as someone receiving it.
  if (file.message.authorId === me.id) return Response.json({ removed: false });
  await db.download.update({ where: { id: download.id }, data: { verifiedAt: new Date() } });

  const removed = (await removeReceivedFiles({ id: file.id })) > 0;
  if (!removed) await announceFile(file.id);
  return Response.json({ removed });
});
