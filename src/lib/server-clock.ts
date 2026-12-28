"use client";

import { useSyncExternalStore } from "react";

/**
 * Countdowns follow the server's clock, so a phone that's two minutes off still shows
 * the right time left. One timer drives every countdown on the page.
 */
let offset = 0;
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

const tick = () => {
  now = Date.now() + offset;
  listeners.forEach((listener) => listener());
};

export function syncClock(serverNow: number) {
  offset = serverNow - Date.now();
  tick();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(tick, 500);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export const useServerNow = () =>
  useSyncExternalStore(
    subscribe,
    () => (now ||= Date.now() + offset),
    () => 0,
  );
