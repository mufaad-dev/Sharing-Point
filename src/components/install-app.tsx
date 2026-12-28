"use client";

import { Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { askToInstall, hasInstallPrompt, PROMPT_CHANGED } from "@/lib/install-prompt";
import { useBrand } from "./brand";

type Way = "prompt" | "iphone" | "firefox";

function findWay(): Way | null {
  const isApp = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  if (isApp || !window.isSecureContext) return null;
  if (hasInstallPrompt()) return "prompt";
  const agent = navigator.userAgent;
  // An iPad says it's a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android.*Firefox/.test(agent) ? "firefox" : null;
}

const STEPS: Record<Exclude<Way, "prompt">, string[]> = {
  iphone: [
    "Tap the Share button of your browser. In Safari it can be behind the three dots next to the address.",
    "Scroll down and tap Add to Home Screen.",
    "Tap Add.",
  ],
  firefox: ["Tap the three dots next to the address.", "Tap Add app to Home screen, or Install.", "Tap Add."],
};

/** Shows up only where the site can be put on the home screen and isn't there yet. */
export function InstallApp() {
  const { siteName } = useBrand();
  const [way, setWay] = useState<Way | null>(null);
  const help = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const look = () => setWay(findWay());
    look();
    addEventListener(PROMPT_CHANGED, look);
    return () => removeEventListener(PROMPT_CHANGED, look);
  }, []);

  if (!way) return null;

  async function install() {
    if (way !== "prompt") return help.current?.showModal();
    await askToInstall();
    setWay(findWay());
  }

  return (
    <>
      <button type="button" className="btn-icon w-auto gap-2 px-3 font-semibold" onClick={install}>
        <Download className="size-5" aria-hidden />
        <span className="translate-y-px">Install app</span>
      </button>
      {way !== "prompt" && (
        <dialog
          ref={help}
          className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl bg-surface p-6 text-text backdrop:bg-black/60"
          onClick={(e) => e.target === e.currentTarget && help.current?.close()}
          aria-labelledby="install-title"
        >
          <div className="flex items-start justify-between gap-4">
            <h2 id="install-title" className="pt-1.5 text-xl font-bold text-balance">
              Put {siteName} on your home screen
            </h2>
            <button type="button" className="btn-icon -mt-1 -mr-2" onClick={() => help.current?.close()} aria-label="Close">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed marker:font-semibold marker:text-muted">
            {STEPS[way].map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
        </dialog>
      )}
    </>
  );
}
