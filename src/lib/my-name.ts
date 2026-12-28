"use client";

/** Remembers the name someone typed last time, in their own browser only. */
export function savedName(): string {
  try {
    return localStorage.getItem("name") ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem("name", name);
  } catch {
    // Not remembered, no harm done.
  }
}
