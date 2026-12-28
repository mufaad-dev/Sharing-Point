import { z } from "zod";
import { db } from "@/server/db";
import { removeFile } from "@/server/files";
import { HttpError, readJson, route } from "@/server/http";
import { requireMember } from "@/server/session";

type Context = { params: Promise<{ code: string; id: string }> };

const Body = z.object({ sha256: z.string().regex(/^[0-9a-f]{64}$/, "Invalid checksum.") });

/**
 * The receiver's browser calls this after saving the file, with the checksum of the bytes
 * it saved. The file is deleted only if that matches what was uploaded. If the checksum is
 * wrong or this call never comes, the file stays until its 5 minutes are up.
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
  await db.download.update({ where: { id: download.id }, data: { verifiedAt: new Date() } });

  // Fetching your own file back doesn't count as someone receiving it.
  if (file.message.authorId === me.id) return Response.json({ removed: false });

  await removeFile(file, "DOWNLOADED", me.name);
  return Response.json({ removed: true });
});
