"use client";

import Link from "next/link";
import { useEffect } from "react";
import { takeDraft } from "@/lib/draft";
import { clearRoomCopies } from "@/lib/local-files";
import { Dial } from "./dial";
import type { Ending } from "./room/use-room";
import { TopBar } from "./top-bar";

const ENDINGS: Record<Ending, { title: string; detail: string }> = {
  expired: {
    title: "This sharing point has closed",
    detail:
      "Its time ran out, so the chat, its voice messages and any files left on the server were deleted. Files you downloaded are still in your Downloads folder.",
  },
  admin: {
    title: "An admin closed this sharing point",
    detail: "The chat, its voice messages and any files left on the server were deleted. Files you downloaded are still in your Downloads folder.",
  },
  removed: {
    title: "An admin removed you",
    detail: "You can't go back into this sharing point. Files you downloaded are still in your Downloads folder.",
  },
};

export function Closed({ code, ending = "expired", title, detail }: { code?: string; ending?: Ending; title?: string; detail?: string }) {
  // The chat's own copies go too, even if this tab was closed when the room ended.
  useEffect(() => {
    if (!code) return;
    void clearRoomCopies(code);
    takeDraft(code);
  }, [code]);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 pb-16 text-center">
        <div className="w-64">
          <Dial minutes={30} fileMinutes={5} value={0} />
        </div>
        <h1 className="mt-6 text-3xl leading-tight font-extrabold text-balance">{title ?? ENDINGS[ending].title}</h1>
        <p className="mt-3 text-lg leading-relaxed text-pretty text-muted">{detail ?? ENDINGS[ending].detail}</p>
        <Link href="/" className="btn-action mt-8 min-h-13 px-6 text-lg">
          Start a new one
        </Link>
      </main>
    </div>
  );
}
