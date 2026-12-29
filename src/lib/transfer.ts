"use client";

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { api, ApiError, OFFLINE } from "./api";
import { forgetLocally, keepLocally } from "./local-files";
import type { Recording } from "./recorder";
import type { FileView, MessageView } from "./types";

type OnProgress = (fraction: number) => void;

export const uploadFile = (code: string, file: File, onProgress: OnProgress, signal: AbortSignal) =>
  upload(`/api/rooms/${code}/files`, file, { "X-File-Name": encodeURIComponent(file.name), "X-File-Type": file.type }, onProgress, signal);

/** Sending the same recording again needs the same nonce, so it can't end up in the chat twice. */
export const uploadVoice = (code: string, { blob, ms, levels }: Recording, nonce: string, onProgress: OnProgress, signal: AbortSignal) =>
  upload(
    `/api/rooms/${code}/voice`,
    blob,
    { "X-Voice-Length": String(Math.ceil(ms)), "X-Voice-Levels": levels, "X-Voice-Nonce": nonce },
    onProgress,
    signal,
  );

/** XMLHttpRequest rather than fetch, because only it reports upload progress. */
function upload(url: string, body: Blob, headers: Record<string, string>, onProgress: OnProgress, signal: AbortSignal): Promise<MessageView> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status === 201
        ? resolve(xhr.response)
        : reject(
            new ApiError(
              xhr.status,
              xhr.response?.error ?? (xhr.status === 413 ? "That file is too big for this server." : "The upload failed. Try again."),
            ),
          );
    xhr.onerror = () => reject(new ApiError(0, OFFLINE));
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort());
    xhr.send(body);
  });
}

async function checksum(blob: Blob): Promise<string> {
  const hash = sha256.create();
  const step = 4 * 1024 * 1024;
  for (let at = 0; at < blob.size; at += step) {
    hash.update(new Uint8Array(await blob.slice(at, at + step).arrayBuffer()));
  }
  return bytesToHex(hash.digest());
}

function saveToDownloads(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export interface Downloaded {
  blob: Blob;
  /** False when the browser wouldn't keep a copy, so the server's copy was left to expire on its own. */
  kept: boolean;
}

/**
 * Download, save, prove, in that order:
 *  1. stream the file and check the length,
 *  2. write it to this browser's storage and read it back,
 *  3. send the server the checksum of the saved copy. After a match from everyone but the sender
 *     it deletes the file.
 * If any step fails the server isn't told, and it keeps the file until its time is up.
 */
export async function downloadFile(code: string, file: FileView, onProgress: (fraction: number) => void): Promise<Downloaded> {
  const url = `/api/rooms/${code}/files/${file.id}`;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.error ?? "The download failed. Try again.");
    }
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onProgress(Math.min(1, received / file.size));
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "The download was interrupted. The file is still on the server, so try again.");
  }
  if (received !== file.size) throw new ApiError(0, "The download was cut short. The file is still on the server, so try again.");

  const blob = new Blob(chunks, { type: file.mime });
  const saved = await keepLocally(code, file.id, blob, file.name, file.mime);
  if (saved) {
    try {
      await confirmReceived(`${url}/received`, await checksum(saved));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        await forgetLocally(code, file.id);
        throw error;
      }
      // The file is safe here. The server just wasn't told, and will delete its copy when time runs out.
    }
  }
  saveToDownloads(blob, file.name);
  return { blob, kept: saved !== null };
}

async function confirmReceived(url: string, sha: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await api(url, "POST", { sha256: sha });
    } catch (error) {
      const worthRetrying = error instanceof ApiError && (error.status === 0 || error.status >= 500);
      if (!worthRetrying || attempt === 3) throw error;
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}
