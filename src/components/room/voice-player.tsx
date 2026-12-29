"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useKeepOpen } from "@/lib/app-update";
import { clock } from "@/lib/format";
import { TICKS } from "@/lib/recorder";
import { Wave } from "./wave";

/** Starting one voice message pauses the one that was playing. */
let playing: HTMLAudioElement | null = null;

export const pausePlayback = () => playing?.pause();

const toLevels = (digits: string) => (digits ? Array.from(digits, (d) => parseInt(d, 16) / 15) : Array.from({ length: TICKS }, () => 0));

export function VoicePlayer({ src, ms, levels, label }: { src: string; ms: number; levels: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState(false);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  useKeepOpen(active);

  // The browser reports its position only a few times a second. Asking on every frame keeps the ticks moving evenly.
  useEffect(() => {
    if (!active) return;
    let frame = requestAnimationFrame(function follow() {
      if (audio.current) setAt(Math.min(ms, audio.current.currentTime * 1000));
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, ms]);

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    if (playing !== el) playing?.pause();
    playing = el;
    setFailed(false);
    if (el.error) el.load();
    // Pausing before it has loaded rejects as well, and that isn't a failure.
    el.play().catch((error: DOMException) => error.name !== "AbortError" && setFailed(true));
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <audio
          ref={audio}
          src={src}
          preload="none"
          onPlay={() => setActive(true)}
          onPause={() => setActive(false)}
          onEnded={() => {
            setActive(false);
            setAt(0);
            if (audio.current) audio.current.currentTime = 0;
          }}
        />
        <button type="button" className="btn-action size-11 shrink-0 rounded-full p-0" onClick={toggle} aria-label={`${active ? "Pause" : "Play"} ${label}`}>
          {active ? <Pause className="size-5 fill-current" aria-hidden /> : <Play className="size-5 translate-x-px fill-current" aria-hidden />}
        </button>
        <span className="relative h-10 min-w-0 flex-1 rounded-md outline-offset-4 has-focus-visible:outline-3 has-focus-visible:outline-tick">
          <Wave levels={toLevels(levels)} played={at / ms} className="h-full" />
          <input
            type="range"
            min={0}
            max={ms}
            step={100}
            value={at}
            onChange={(e) => {
              const to = Number(e.target.value);
              setAt(to);
              if (audio.current) audio.current.currentTime = to / 1000;
            }}
            aria-label="Position"
            aria-valuetext={`${clock(at)} of ${clock(ms)}`}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <span className="w-9 shrink-0 text-right text-sm tabular-nums">{clock(at || ms)}</span>
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-flag">
          This can&apos;t be played here.{" "}
          <a href={src} download className="font-semibold underline underline-offset-4">
            Save it instead
          </a>
        </p>
      )}
    </div>
  );
}
