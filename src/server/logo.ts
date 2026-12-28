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

/** Saves a logo sent as base64 and returns its file name. The name changes with the content, so browsers never show an old one. */
export async function storeLogo(base64: string) {
  const data = Buffer.from(base64, "base64");
  if (data.length > MAX_LOGO_BYTES) throw new HttpError(413, "Use a logo under 2 MB.");
  const kind = kindOf(data);
  if (!kind) throw new HttpError(415, "Use a PNG, JPG, WebP or SVG image for the logo.");
  const name = `logo-${createHash("sha256").update(data).digest("hex").slice(0, 16)}.${kind}`;
  await mkdir(config.brandDir, { recursive: true });
  await writeFile(path.join(config.brandDir, name), data);
  return name;
}

export async function deleteLogo(name: string | null) {
  if (name && name !== settings().logoFile) await rm(path.join(config.brandDir, name), { force: true });
}

export async function readLogo() {
  const name = settings().logoFile;
  if (!name) return null;
  const data = await readFile(path.join(config.brandDir, name)).catch(() => null);
  return data && { data, type: TYPES[name.split(".").pop()!] };
}

export function logoUrl() {
  const name = settings().logoFile;
  return name ? `/brand/logo?v=${name.replace(/\D*([0-9a-f]{16}).*/, "$1")}` : null;
}
