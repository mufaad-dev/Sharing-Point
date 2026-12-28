"use client";

import { useEffect } from "react";

/** See app/sw.js. The site works the same without it, so a browser that refuses is no problem. */
export function ServiceWorker() {
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
