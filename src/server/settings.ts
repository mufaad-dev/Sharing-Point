import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma, Settings } from "@/generated/prisma/client";
import { DEFAULT_ACCENT, DEFAULT_BASE } from "@/lib/theme";
import { config } from "./config";
import { db } from "./db";

const store = globalThis as unknown as { __spSettings?: Settings };

const DEFAULT_PORT = 4442;

/** Used only while `next build` runs, when there is no database. */
const blank: Settings = {
  id: 1,
  installedAt: null,
  domain: "",
  siteName: "Sharing Point",
  shortDescription: "",
  description: "",
  logoFile: null,
  showName: true,
  accentColor: DEFAULT_ACCENT,
  baseColor: DEFAULT_BASE,
  defaultTheme: "dark",
  adminPath: "admin",
  port: DEFAULT_PORT,
  previousPort: null,
  roomMinutes: 30,
  fileMinutes: 5,
  voiceMinutes: 10,
  maxFileMb: 100,
  maxRoomMb: 500,
  adminNotice: true,
  siteLocked: false,
  sitePasswordHash: "",
  recaptchaSiteKey: "",
  recaptchaSecretKey: "",
  cronSecret: "",
  instanceSecret: "",
};

/** What the admin chose. Kept in memory because every request needs it. */
export const settings = (): Settings => store.__spSettings ?? blank;

export const isInstalled = () => settings().installedAt !== null;

export async function loadSettings() {
  const port = Number(process.env.APP_PORT) || DEFAULT_PORT;
  let row = await db.settings.upsert({
    where: { id: 1 },
    create: { id: 1, port, cronSecret: randomBytes(24).toString("hex"), instanceSecret: randomBytes(32).toString("hex") },
    update: {},
  });
  // Before the setup is finished APP_PORT decides. After that the admin panel does.
  if ((config.portIsFixed || !row.installedAt) && row.port !== port) {
    row = await db.settings.update({ where: { id: 1 }, data: { port, previousPort: null } });
  }
  store.__spSettings = row;
}

export async function saveSettings(data: Prisma.SettingsUpdateInput) {
  store.__spSettings = await db.settings.update({ where: { id: 1 }, data });
  return store.__spSettings;
}

/** Finishes the installation once. A second attempt, even at the same moment, gets false. */
export async function install(data: Prisma.SettingsUpdateInput, admin: { email: string; passwordHash: string }) {
  const done = await db.$transaction(async (tx) => {
    const { count } = await tx.settings.updateMany({ where: { id: 1, installedAt: null }, data: { ...data, installedAt: new Date() } });
    if (count === 0) return null;
    return tx.admin.create({ data: admin });
  });
  if (done) store.__spSettings = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  return done;
}
