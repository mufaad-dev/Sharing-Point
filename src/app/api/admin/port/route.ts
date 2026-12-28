import { z } from "zod";
import { requireAdmin } from "@/server/admin-auth";
import { adminSettings } from "@/server/admin-views";
import { PORT_HEADER } from "@/server/client";
import { config } from "@/server/config";
import { hub } from "@/server/hub";
import { HttpError, readJson, route } from "@/server/http";
import { saveSettings, settings } from "@/server/settings";

/** Ports browsers refuse to open, from the Fetch standard. */
const BLOCKED = new Set([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);

const Body = z.object({
  port: z
    .number("Enter a port number.")
    .int("Enter a port number.")
    .min(1024, "Use a port between 1024 and 65535.")
    .max(65535, "Use a port between 1024 and 65535.")
    .refine((port) => !BLOCKED.has(port), "Browsers refuse to open that port. Pick another."),
});

/**
 * Moves the app to another port without a restart. The old one keeps working, so a proxy that
 * still points at it doesn't break and a firewall can't lock the admin out.
 */
export const POST = route(async (request: Request) => {
  await requireAdmin(request);
  if (config.portIsFixed) throw new HttpError(409, "Docker decides the port here. Change APP_PORT in the .env file and run Docker again.");
  const { port } = await readJson(request, Body);
  const { port: current, previousPort } = settings();
  if (port === current) throw new HttpError(400, `The app is already on port ${port}.`);
  if (previousPort && port !== previousPort) throw new HttpError(409, `Close port ${previousPort} first, then change the port again.`);

  try {
    await hub()!.listen(port);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "EADDRINUSE") throw new HttpError(409, `Another program is using port ${port}. Pick a different one.`);
    throw error;
  }
  await saveSettings({ port, previousPort: current });
  return Response.json(adminSettings());
});

/** Closes the old port. Refused while the admin is still using it, because that would cut them off. */
export const DELETE = route(async (request: Request) => {
  await requireAdmin(request);
  const { previousPort } = settings();
  if (!previousPort) return Response.json(adminSettings());
  if (request.headers.get(PORT_HEADER) === String(previousPort)) {
    throw new HttpError(409, `You're connected through port ${previousPort} right now. Open the admin panel on the new port, then close the old one from there.`);
  }
  await saveSettings({ previousPort: null });
  hub()!.close(previousPort);
  return Response.json(adminSettings());
});
