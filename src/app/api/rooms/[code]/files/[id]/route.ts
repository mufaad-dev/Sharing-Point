import { db } from "@/server/db";
import { fileResponse, removeFile } from "@/server/files";
import { HttpError, route } from "@/server/http";
import { requireMember } from "@/server/session";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string; id: string }> };

const gone = () => new HttpError(410, "This file is no longer on the server.");

/** Streams the file. It stays on the server until the receiver confirms it at /received. */
export const GET = route(async (_request: Request, { params }: Context) => {
  const { code, id } = await params;
  const { room, me } = await requireMember(code);
  const file = await db.sharedFile.findFirst({ where: { id, roomId: room.id } });
  if (!file || file.status !== "AVAILABLE") throw gone();
  if (file.expiresAt.getTime() <= Date.now()) {
    await removeFile(file, "EXPIRED");
    throw gone();
  }

  await db.download.upsert({
    where: { fileId_participantId: { fileId: file.id, participantId: me.id } },
    create: { fileId: file.id, participantId: me.id },
    update: { startedAt: new Date() },
  });

  const response = await fileResponse(file);
  if (!response) throw gone();
  return response;
});
