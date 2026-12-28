import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import { HttpError } from "./http";
import { settings } from "./settings";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

/** Goes by the bytes, not by the name or type the browser gave. */
function kindOf(data: Buffer): string | null {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (/^\uFEFF?\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(data.subarray(0, 4096).toString("utf8"))) return "svg";
  return null;
}

const iconName = (logo: string) => logo.replace(/\.\w+$/, ".icon.png");

/**
 * Saves a logo sent as base64 and returns its file name. The name changes with the content, so browsers never show an old one.
 * `icon` is the same logo as a PNG, drawn by the admin's browser: that can open every format and has the fonts an SVG may need.
 */
export async function storeLogo(base64: string, icon?: string | null) {
  const data = Buffer.from(base64, "base64");
  if (data.length > MAX_LOGO_BYTES) throw new HttpError(413, "Use a logo under 2 MB.");
  const kind = kindOf(data);
  if (!kind) throw new HttpError(415, "Use a PNG, JPG, WebP or SVG image for the logo.");
  const name = `logo-${createHash("sha256").update(data).digest("hex").slice(0, 16)}.${kind}`;
  await mkdir(config.brandDir, { recursive: true });
  await writeFile(path.join(config.brandDir, name), data);
  const png = Buffer.from(icon ?? "", "base64");
  if (kindOf(png) === "png") await writeFile(path.join(config.brandDir, iconName(name)), png);
  return name;
}

export async function deleteLogo(name: string | null) {
  if (!name || name === settings().logoFile) return;
  for (const file of [name, iconName(name)]) await rm(path.join(config.brandDir, file), { force: true });
}

export async function readLogo() {
  const name = settings().logoFile;
  if (!name) return null;
  const data = await readFile(path.join(config.brandDir, name)).catch(() => null);
  return data && { data, type: TYPES[name.split(".").pop()!] };
}

/** The logo in a form an app icon can be made from, and how much wider than high it is. */
export async function readLogoForIcon() {
  const name = settings().logoFile;
  if (!name) return null;
  const png = await readFile(path.join(config.brandDir, iconName(name))).catch(() => null);
  if (png) return { data: png, type: TYPES.png, ratio: png.readUInt32BE(16) / png.readUInt32BE(20) };
  // Uploaded before app icons existed. WebP can't be drawn here, so those get the standard icon until the logo is saved again.
  return name.endsWith(".webp") ? null : { ...(await readLogo())!, ratio: 1 };
}

export function logoUrl() {
  const name = settings().logoFile;
  return name ? `/brand/logo?v=${name.replace(/\D*([0-9a-f]{16}).*/, "$1")}` : null;
}
