import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { settings } from "./settings";

const DAY = 86_400_000;

const sign = (day: number) => createHmac("sha256", settings().instanceSecret).update(`setup-script:${day}`).digest("hex").slice(0, 20);

/**
 * The server fetches the setup script with curl, where the admin isn't signed in. This key in the
 * link takes the place of the sign-in. It works until the end of the next day.
 */
export const scriptKey = () => sign(Math.floor(Date.now() / DAY));

export function isScriptKey(given: string) {
  const today = Math.floor(Date.now() / DAY);
  return [today, today - 1].some((day) => {
    const key = sign(day);
    return given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
  });
}
