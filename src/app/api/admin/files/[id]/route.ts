import { requireAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { fileResponse } from "@/server/files";
import { HttpError, route } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

/** Lets an admin look at a shared file while the server still has it. This doesn't count as receiving it. */
export const GET = route(async (request: Request, { params }: Context) => {
  await requireAdmin(request);
  const file = await db.sharedFile.findUnique({ where: { id: (await params).id } });
  const response = file?.status === "AVAILABLE" && (await fileResponse(file));
  if (!response) throw new HttpError(410, "This file is no longer on the server.");
  return response;
});
