import "server-only";
import type { AdminOverview, AdminRoom, AdminSettings } from "@/lib/types";
import { isOnline } from "./bus";
import { captchaRefused } from "./captcha";
import { deviceName } from "./client";
import { config } from "./config";
import { db } from "./db";
import { logoUrl } from "./logo";
import { scriptKey } from "./script-key";
import { settings } from "./settings";
import { MESSAGE_PARTS, messageView } from "./views";

export interface Connection {
  id: string;
  personId: string;
  since: number;
  ip: string;
  transport: string;
}

export async function adminOverview(): Promise<AdminOverview> {
  const rooms = await db.room.findMany({
    where: { expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    include: {
      participants: { where: { removedAt: null }, select: { id: true } },
      files: { where: { status: "AVAILABLE" }, select: { size: true } },
      _count: { select: { messages: true } },
    },
  });
  return {
    now: Date.now(),
    rooms: rooms.map((room) => ({
      id: room.id,
      code: room.code,
      createdAt: room.createdAt.getTime(),
      expiresAt: room.expiresAt.getTime(),
      people: room.participants.length,
      online: room.participants.filter((p) => isOnline(p.id)).length,
      messages: room._count.messages,
      files: room.files.length,
      bytesHeld: room.files.reduce((sum, file) => sum + file.size, 0),
    })),
  };
}

export async function adminRoom(roomId: string, connections: Connection[]): Promise<AdminRoom | null> {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: {
      participants: { orderBy: { joinedAt: "asc" } },
      messages: { include: MESSAGE_PARTS, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
  if (!room) return null;
  return {
    now: Date.now(),
    id: room.id,
    code: room.code,
    createdAt: room.createdAt.getTime(),
    expiresAt: room.expiresAt.getTime(),
    people: room.participants.map((p) => ({
      id: p.id,
      name: p.name,
      isOwner: p.isOwner,
      online: isOnline(p.id),
      ip: p.ip,
      device: deviceName(p.userAgent),
      joinedAt: p.joinedAt.getTime(),
      removed: p.removedAt !== null,
      connections: connections.filter((c) => c.personId === p.id).map(({ id, since, ip, transport }) => ({ id, since, ip, transport })),
    })),
    messages: room.messages.map(messageView),
  };
}

export function adminSettings(): AdminSettings {
  const s = settings();
  return {
    domain: s.domain,
    siteName: s.siteName,
    shortDescription: s.shortDescription,
    description: s.description,
    logoUrl: logoUrl(),
    showName: s.showName,
    accentColor: s.accentColor,
    baseColor: s.baseColor,
    defaultTheme: s.defaultTheme === "light" ? "light" : "dark",
    adminPath: s.adminPath,
    port: config.publicPort ?? s.port,
    previousPort: s.previousPort,
    portIsFixed: config.portIsFixed,
    roomMinutes: s.roomMinutes,
    fileMinutes: s.fileMinutes,
    voiceMinutes: s.voiceMinutes,
    maxFileMb: s.maxFileMb,
    maxRoomMb: s.maxRoomMb,
    adminNotice: s.adminNotice,
    siteLocked: s.siteLocked,
    hasSitePassword: !!s.sitePasswordHash,
    recaptchaSiteKey: s.recaptchaSiteKey,
    hasRecaptchaSecret: !!s.recaptchaSecretKey,
    usesTestCaptcha: config.recaptcha.isTest,
    captchaRefused: captchaRefused(),
    cronSecret: s.cronSecret,
    scriptKey: scriptKey(),
  };
}
