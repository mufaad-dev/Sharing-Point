import "server-only";
import path from "node:path";
import type { Limits } from "@/lib/types";
import { settings } from "./settings";

const MB = 1024 * 1024;
const inApp = (folder: string) => path.resolve(/*turbopackIgnore: true*/ folder);

const databaseFile = inApp((process.env.DATABASE_URL ?? "file:./data/sharing-point.db").replace(/^file:/, ""));

/** Google's published test keys. They approve everyone, so the admin panel nags until they're replaced. */
const TEST_SITE_KEY = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI";
const TEST_SECRET_KEY = "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe";

/**
 * The first group comes from the environment and is fixed while the app runs. The rest reads
 * what the admin saved, so a change applies to the next request.
 */
export const config = {
  databaseFile,
  /** Shared files and voice messages, until their time is up. */
  storageDir: inApp(process.env.STORAGE_DIR ?? "./attachments"),
  /** The logo, next to the database. */
  brandDir: path.join(path.dirname(databaseFile), "brand"),
  maxPeople: 50,
  /** Docker publishes one fixed port in bridge mode, so there the admin can't move the app from the browser. */
  portIsFixed: process.env.PORT_FIXED === "1",
  /** The port people use to reach the app, when that isn't the one it listens on. */
  publicPort: Number(process.env.PUBLIC_PORT) || null,

  get roomMs() {
    return settings().roomMinutes * 60_000;
  },
  get fileMs() {
    return settings().fileMinutes * 60_000;
  },
  get voiceMs() {
    return settings().voiceMinutes * 60_000;
  },
  get maxFileBytes() {
    return settings().maxFileMb * MB;
  },
  get maxRoomBytes() {
    return settings().maxRoomMb * MB;
  },
  get recaptcha() {
    const { recaptchaSiteKey, recaptchaSecretKey } = settings();
    const own = !!recaptchaSiteKey && !!recaptchaSecretKey;
    return {
      isTest: !own,
      siteKey: own ? recaptchaSiteKey : TEST_SITE_KEY,
      secretKey: own ? recaptchaSecretKey : TEST_SECRET_KEY,
      // https://www.recaptcha.net works where google.com is blocked.
      host: (process.env.RECAPTCHA_HOST || "https://www.google.com").replace(/\/+$/, ""),
    };
  },
};

export const limits = (): Limits => ({
  roomMinutes: settings().roomMinutes,
  fileMinutes: settings().fileMinutes,
  voiceMinutes: settings().voiceMinutes,
  maxFileBytes: config.maxFileBytes,
});
