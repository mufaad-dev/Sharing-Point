"use client";

import { createStore, del, entries, get, set, type UseStore } from "idb-keyval";
import { extension } from "./format";

/**
 * The receiver's (and sender's) own copy of each file, kept in this browser's IndexedDB.
 * Once a file has left the server, the chat opens it from here. A web page isn't allowed
 * to reach into the Downloads folder, so downloads are saved there AND kept here.
 */
interface Stored {
  blob: Blob;
  name: string;
  mime: string;
  storedAt: number;
}

export interface LocalCopy {
  href: string;
  /** Opens in a new tab. Otherwise the click saves it for another app to open. */
  viewable: boolean;
  isImage: boolean;
  name: string;
}

let store: UseStore | undefined;
const files = () => (store ??= createStore("sharing-point", "files"));
const keyOf = (code: string, fileId: string) => `${code}/${fileId}`;

const IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]);
const MEDIA = /^(audio|video)\/[a-z0-9.+-]+$/;
const TEXT = new Set(
  "txt log md csv tsv json jsonl xml yml yaml toml ini env conf js mjs cjs jsx ts tsx css scss less html htm svg php py rb go rs java kt swift c h cpp hpp cs sh bash sql prisma vue dockerfile".split(
    " ",
  ),
);

/**
 * A blob: page runs with this site's permissions, so only types that can't run scripts
 * open as themselves. HTML, SVG and source code open as plain text.
 */
function safeType(name: string, mime: string): string | null {
  if (IMAGES.has(mime) || mime === "application/pdf" || MEDIA.test(mime)) return mime;
  if (mime.startsWith("text/") || mime === "application/json" || TEXT.has(extension(name))) return "text/plain;charset=utf-8";
  return null;
}

export function toLocalCopy(blob: Blob, name: string, mime: string): LocalCopy {
  const type = safeType(name, mime);
  return {
    href: URL.createObjectURL(new Blob([blob], { type: type ?? "application/octet-stream" })),
    viewable: type !== null,
    isImage: IMAGES.has(mime),
    name,
  };
}

/** Stores the file and hands back what was actually written, or null if the browser refused. */
export async function keepLocally(code: string, fileId: string, blob: Blob, name: string, mime: string): Promise<Blob | null> {
  try {
    await set(keyOf(code, fileId), { blob, name, mime, storedAt: Date.now() } satisfies Stored, files());
    const saved = await get<Stored>(keyOf(code, fileId), files());
    return saved && saved.blob.size === blob.size ? saved.blob : null;
  } catch {
    return null; // Private window, or the disk quota is full.
  }
}

export async function forgetLocally(code: string, fileId: string) {
  await del(keyOf(code, fileId), files()).catch(() => {});
}

/** Loads this room's copies, and clears out ones left behind by rooms from over a day ago. */
export async function loadLocalCopies(code: string): Promise<Map<string, LocalCopy>> {
  const found = new Map<string, LocalCopy>();
  try {
    for (const [key, value] of await entries<string, Stored>(files())) {
      const [room, fileId] = key.split("/");
      if (room === code) found.set(fileId, toLocalCopy(value.blob, value.name, value.mime));
      else if (value.storedAt < Date.now() - 86_400_000) await del(key, files());
    }
  } catch {
    // No IndexedDB here. Files still download, they just can't be reopened from the chat later.
  }
  return found;
}

export async function clearRoomCopies(code: string) {
  try {
    for (const [key] of await entries<string, Stored>(files())) {
      if (key.startsWith(`${code}/`)) await del(key, files());
    }
  } catch {
    // Nothing stored, nothing to clear.
  }
}
