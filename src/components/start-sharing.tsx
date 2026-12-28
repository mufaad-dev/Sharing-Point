"use client";

import { LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import { savedName } from "@/lib/my-name";
import { Recaptcha } from "./recaptcha";

export function StartSharing({ siteKey, host }: { siteKey: string; host: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const startButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useKeepOpen(open);

  const close = useCallback(() => {
    setOpen(false);
    startButton.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  async function create(captcha: string) {
    setCreating(true);
    setError("");
    try {
      const { code } = await api<{ code: string }>("/api/rooms", "POST", { captcha, name: savedName() });
      router.push(`/s/${code}`);
    } catch (e) {
      setError(messageOf(e));
      setCreating(false);
      setAttempt((n) => n + 1);
    }
  }

  return (
    <>
      <button
        ref={startButton}
        type="button"
        className="btn-action min-h-13 shrink-0 px-6 text-lg"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        Start sharing
      </button>

      {/* Not a native <dialog>: Google adds its picture challenge to <body>, and a modal
          <dialog> would sit on top of it and block every click. */}
      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && !creating && close()}
        >
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="captcha-title"
            tabIndex={-1}
            className="w-full max-w-[25rem] rounded-2xl bg-surface p-6 outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="captcha-title" className="pt-1.5 text-xl font-bold">
                Confirm you&apos;re not a robot
              </h2>
              <button type="button" className="btn-icon -mt-1 -mr-2" onClick={close} disabled={creating} aria-label="Close">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <p className="mt-1 mb-5 text-muted">Your sharing point opens as soon as this passes.</p>

            {creating ? (
              <p className="flex min-h-[78px] items-center gap-3 font-semibold" role="status">
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
                Opening your sharing point
              </p>
            ) : (
              <Recaptcha siteKey={siteKey} host={host} attempt={attempt} onVerified={create} />
            )}
            {error && (
              <p role="alert" className="mt-4 text-flag">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
