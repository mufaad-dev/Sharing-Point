"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { fetchNewVersion, FREE, isKeptOpen, LOOK, SAVE } from "@/lib/app-update";
import { Mark, useBrand } from "./brand";

const LOOK_EVERY = 60_000;
/** Nobody should lose the page in the middle of a sentence. */
const TYPING = 10_000;
const AFTER_FAILING = 5 * 60_000;
const TICKS = 24;
const DONE = "updated-to";

/**
 * Notices that the server runs a newer version than this page, shows that it's updating and loads
 * the page again. An installed app needs this most: phones keep it open for days. It looks when
 * the app is opened or comes back to the front, when the live connection returns, and every minute.
 */
export function AppUpdate({ version }: { version: string }) {
  const { siteName } = useBrand();
  const [running] = useState(version); // A refresh hands down the server's version, while this page still runs the old one.
  const [progress, setProgress] = useState<number | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  const updating = progress !== null;

  useEffect(() => {
    if (updating) box.current?.showModal();
    else box.current?.close();
  }, [updating]);

  useEffect(() => {
    let newer = "";
    let busy = false;
    let typedAt = 0;
    let notBefore = 0;

    async function look() {
      if (busy || document.hidden || Date.now() < notBefore) return;
      busy = true;
      try {
        newer ||= await findNewer();
        if (newer && !isKeptOpen() && Date.now() - typedAt > TYPING) await update();
      } finally {
        busy = false;
      }
    }

    async function findNewer() {
      const { version: latest } = await api<{ version?: string }>("/api/health").catch(() => ({ version: "" }));
      // The page was already loaded again for this version. If that didn't help, doing it once more won't either.
      return latest && latest !== running && sessionStorage.getItem(DONE) !== latest ? latest : "";
    }

    async function update() {
      try {
        await fetchNewVersion(setProgress);
        if (isKeptOpen()) return setProgress(null); // A file that was being picked has arrived. FREE brings us back here.
        sessionStorage.setItem(DONE, newer);
        dispatchEvent(new Event(SAVE));
        location.reload();
        await new Promise(() => {}); // Keeps the window up until the page is gone.
      } catch {
        setProgress(null);
        notBefore = Date.now() + AFTER_FAILING;
      }
    }

    const typed = () => (typedAt = Date.now());
    const lookIfNewer = () => newer && look();
    const timer = setInterval(look, LOOK_EVERY);
    const soon = setInterval(lookIfNewer, 2_000);
    addEventListener("input", typed, true);
    addEventListener("online", look);
    addEventListener(LOOK, look);
    addEventListener(FREE, lookIfNewer);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      clearInterval(soon);
      removeEventListener("input", typed, true);
      removeEventListener("online", look);
      removeEventListener(LOOK, look);
      removeEventListener(FREE, lookIfNewer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [running]);

  return (
    <dialog
      ref={box}
      className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-surface p-6 text-text outline-none backdrop:bg-ground/90"
      onCancel={(e) => e.preventDefault()}
      aria-labelledby="update-title"
      aria-describedby="update-text"
    >
      {updating && (
        <>
          <Mark />
          <h2 id="update-title" className="mt-5 text-xl font-bold text-balance">
            Updating {siteName}
          </h2>
          <p id="update-text" className="mt-1.5 leading-relaxed text-pretty text-muted">
            There&apos;s a new version. This takes a few seconds and brings you back to this page.
          </p>
          <div
            role="progressbar"
            aria-label="Update"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="mt-6 flex h-5 justify-between gap-1"
          >
            {Array.from({ length: TICKS }, (_, i) => (
              <span
                key={i}
                className={`flex-1 rounded-[2px] transition-colors duration-200 motion-reduce:transition-none ${i < progress * TICKS ? "bg-tick" : "bg-spent"}`}
                style={{ transitionDelay: `${i * 45}ms` }}
              />
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}
