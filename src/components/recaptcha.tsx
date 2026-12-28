"use client";

import { useEffect, useRef, useState } from "react";

interface Grecaptcha {
  ready(callback: () => void): void;
  render(element: HTMLElement, options: Record<string, unknown>): number;
  reset(id?: number): void;
}
declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

let loading: Promise<Grecaptcha> | undefined;

function loadScript(host: string) {
  loading ??= new Promise<Grecaptcha>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${host}/recaptcha/api.js?render=explicit`;
    script.async = true;
    script.onload = () => window.grecaptcha?.ready(() => resolve(window.grecaptcha!));
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject();
    };
    document.head.append(script);
  });
  return loading;
}

/** Google's v2 "I'm not a robot" checkbox. Change `attempt` to get a fresh one, since each answer works once. */
export function Recaptcha({
  siteKey,
  host,
  attempt,
  onVerified,
}: {
  siteKey: string;
  host: string;
  attempt: number;
  onVerified: (token: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(onVerified);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    done.current = onVerified;
  });

  useEffect(() => {
    let cancelled = false;
    // Google refuses to render twice into one element, so each attempt gets its own.
    const slot = document.createElement("div");
    box.current?.replaceChildren(slot);
    loadScript(host).then(
      (grecaptcha) => {
        if (cancelled) return;
        grecaptcha.render(slot, {
          sitekey: siteKey,
          theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
          size: window.innerWidth < 380 ? "compact" : "normal",
          callback: (token: string) => done.current(token),
          "error-callback": () => setFailed(true),
        });
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [siteKey, host, attempt, retry]);

  return (
    <>
      <div ref={box} className={failed ? "hidden" : "min-h-[78px]"} />
      {failed && (
        <div>
          <p className="text-muted">reCAPTCHA didn&apos;t load. An ad blocker or your network may be stopping it.</p>
          <button
            type="button"
            className="btn-quiet mt-4"
            onClick={() => {
              setFailed(false);
              setRetry((n) => n + 1);
            }}
          >
            Load it again
          </button>
        </div>
      )}
    </>
  );
}
