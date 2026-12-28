"use client";

import { Check, Copy, RotateCw, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { messageOf } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { clock, minutesLabel } from "@/lib/format";
import { useServerNow } from "@/lib/server-clock";
import type { Limits } from "@/lib/types";
import type { Me } from "../sharing-point";
import { ThemeToggle } from "../theme-toggle";
import { Ticks } from "../ticks";
import { Mark } from "../brand";
import { SidePanel } from "./side-panel";
import type { useRoom } from "./use-room";

type RoomState = ReturnType<typeof useRoom>;

export function RoomHeader({ code, limits, me, room }: { code: string; limits: Limits; me: Me; room: RoomState }) {
  const [copied, setCopied] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const here = room.people.filter((p) => p.online).length;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    // Sideways with the keyboard open there is hardly any room. Then the messages go first.
    <header className="shrink-0 border-b border-line [@container_room_(height<13rem)]:hidden">
      <div className="flex h-14 items-center gap-1 px-3 sm:px-5">
        <Link href="/" className="mr-2 p-1" aria-label="Home">
          <Mark small />
        </Link>
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 rounded-lg px-2 font-mono whitespace-nowrap hover:bg-raised"
          onClick={async () => setCopied(await copyText(`${location.origin}/s/${code}`))}
          aria-label={`Copy the link to ${code}`}
        >
          <span className="translate-y-px">{code}</span>
          {copied ? <Check className="size-4 text-ok" aria-hidden /> : <Copy className="size-4 text-muted" aria-hidden />}
          <span role="status" className="font-sans text-sm text-ok">
            {copied && "Link copied"}
          </span>
        </button>
        <div className="flex-1" />
        <button
          type="button"
          className="btn-icon w-auto gap-2 px-3 lg:hidden"
          onClick={() => sheet.current?.showModal()}
          aria-label={`Invite and people, ${here} here`}
        >
          <Users className="size-5" aria-hidden />
          <span className="translate-y-px font-semibold">{here || ""}</span>
        </button>
        <ThemeToggle />
      </div>

      <Meter ask={room.ask} limits={limits} isOwner={me.isOwner} expiresAt={room.expiresAt} />

      {!room.online && (
        <p role="status" className="bg-raised px-5 py-2 text-center">
          Connection lost. Reconnecting.
        </p>
      )}

      <dialog
        ref={sheet}
        className="mx-auto mt-[calc(var(--visible-top,0px)+var(--visible-height,100dvh)*0.05)] mb-auto max-h-[calc(var(--visible-height,100dvh)*0.9)] w-[min(24rem,calc(100vw-2rem))] rounded-2xl bg-surface text-text backdrop:bg-black/60 lg:hidden"
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
        aria-label="Invite and people"
      >
        <button type="button" className="btn-icon absolute top-2 right-2" onClick={() => sheet.current?.close()} aria-label="Close">
          <X className="size-5" aria-hidden />
        </button>
        <SidePanel code={code} me={me} people={room.people} ask={room.ask} />
      </dialog>
    </header>
  );
}

/** The room's 30 minutes, one tick each, with the button that fills them back up. */
function Meter({ ask, limits, isOwner, expiresAt }: { ask: RoomState["ask"]; limits: Limits; isOwner: boolean; expiresAt: number }) {
  const now = useServerNow();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const total = limits.roomMinutes * 60_000;
  const left = expiresAt ? Math.max(0, expiresAt - now) : total;
  const low = left < Math.min(5 * 60_000, total / 3);

  async function renew() {
    setBusy(true);
    setError("");
    try {
      await ask("renew", null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-4 pb-3 sm:px-5 [@container_room_(height<20rem)]:hidden">
      <div className="flex items-center gap-3 sm:gap-5">
        <Ticks totalMs={total} leftMs={left} low={low} className="h-5 flex-1 gap-[2px] sm:gap-1" />
        <p role="timer" className={`shrink-0 text-right leading-tight tabular-nums ${low ? "text-flag" : ""}`}>
          <span className="text-lg font-bold">{expiresAt ? clock(left) : "--:--"}</span> <span className="text-sm">left</span>
        </p>
        {isOwner && (
          <button
            type="button"
            className={`${low ? "btn-action" : "btn-quiet"} shrink-0 px-3 sm:px-4`}
            onClick={renew}
            disabled={busy || !expiresAt}
            title={`Set the time left back to ${minutesLabel(limits.roomMinutes)}`}
          >
            <RotateCw className={`size-4 ${busy ? "animate-spin" : ""}`} aria-hidden />
            <span className="translate-y-px">
              Renew<span className="max-sm:sr-only"> expiry</span>
            </span>
          </button>
        )}
      </div>
      {low && expiresAt > 0 && (
        <p role="status" className="mt-2 text-sm text-flag">
          {isOwner
            ? "Closing soon. Renew the expiry to keep the chat, or it will be deleted."
            : "Closing soon. The chat is deleted when the time runs out, so copy anything you need."}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-flag">
          {error}
        </p>
      )}
    </div>
  );
}
