import { z } from "zod";
import { checkPassword, hashPassword } from "../../../../../bin/password.mjs";
import { endSessions, requireAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { HttpError, readJson, route } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { rules } from "@/server/setting-rules";

const Body = z.object({
  currentPassword: z.string().max(200),
  email: rules.email,
  /** Left out to keep the current one. */
  newPassword: rules.password.optional(),
});

/** Changes the sign-in details. A new password signs out every other device. */
export const PATCH = route(async (request: Request) => {
  const session = await requireAdmin(request);
  const { currentPassword, email, newPassword } = await readJson(request, Body);
  rateLimit(`account:${session.adminId}`, 10, 15 * 60_000, "Too many attempts. Wait 15 minutes and try again.");
  if (!(await checkPassword(currentPassword, session.admin.passwordHash))) throw new HttpError(403, "The current password isn't right.");

  await db.admin.update({
    where: { id: session.adminId },
    data: { email, ...(newPassword && { passwordHash: await hashPassword(newPassword) }) },
  });
  if (newPassword) await endSessions({ except: session.id });
  return Response.json({ email });
});
