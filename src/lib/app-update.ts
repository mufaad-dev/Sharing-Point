"use client";

import { useEffect } from "react";

/** Asks components/app-update.tsx to look for a new version right away. */
export const LOOK = "look-for-update";
/** Sent just before the page is loaded again. Whoever has something half-written puts it away. */
export const SAVE = "save-for-update";
/** Sent when the last thing that kept the page open is done. */
export const FREE = "free-for-update";

let keeping = 0;
export const isKeptOpen = () => keeping > 0;

/** While `active`, the page isn't loaded again for a new version, because something would be lost. */
export function useKeepOpen(active: boolean) {
  useEffect(() => {
    if (!active) return;
    keeping++;
    return () => {
      if (--keeping === 0) dispatchEvent(new Event(FREE));
    };
  }, [active]);
}

/** Long enough to read what is happening, also when there is hardly anything to fetch. */
const SHOWN_FOR = 1_800;

/**
 * Fetches the page and its scripts and styles from the new version, so loading it again takes no
 * time. The first progress comes when the server has answered, so nothing shows if it doesn't.
 */
export async function fetchNewVersion(onProgress: (fraction: number) => void) {
  const signal = AbortSignal.timeout(20_000);
  const page = await fetch(location.href, { cache: "no-store", signal });
  if (page.status >= 500) throw new Error("The server isn't ready.");
  const files = [...new Set((await page.text()).match(/\/_next\/static\/[\w./~-]+\.(?:js|css)/g))];
  let done = 0;
  onProgress(0);
  const results = await Promise.allSettled([
    new Promise((resolve) => setTimeout(resolve, SHOWN_FOR)),
    ...files.map(async (file) => {
      const response = await fetch(file, { signal });
      if (!response.ok) throw new Error(`${file} is missing.`);
      await response.arrayBuffer();
      onProgress(++done / files.length);
    }),
  ]);
  if (results.some((result) => result.status === "rejected")) throw new Error("The new version couldn't be fetched.");
}
