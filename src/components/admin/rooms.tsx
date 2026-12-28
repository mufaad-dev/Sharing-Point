"use client";

import Link from "next/link";
import { clock, fileSize, timeOfDay } from "@/lib/format";
import { useServerNow } from "@/lib/server-clock";
import type { RoomRow } from "@/lib/types";
import { Ticks } from "../ticks";
import { useLive } from "./live";
import { usePanel } from "./shell";
import { PageTitle } from "./ui";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Rooms() {
  const { overview } = useLive();
  const rooms = overview?.rooms ?? [];
  const online = rooms.reduce((sum, room) => sum + room.online, 0);
  const files = rooms.reduce((sum, room) => sum + room.files, 0);
  const held = rooms.reduce((sum, room) => sum + room.bytesHeld, 0);

  return (
    <>
      <PageTitle title="Rooms">
        {!overview
          ? "Loading the open rooms."
          : rooms.length === 0
            ? "No rooms are open right now. New ones show up here the moment someone starts sharing."
            : `${count(rooms.length, "room")} open, ${count(online, "person", "people")} connected, ${
                files ? `${count(files, "file")} waiting for download (${fileSize(held)})` : "no files waiting for download"
              }.`}
      </PageTitle>
      {rooms.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-line">
          {rooms.map((room) => (
            <Row key={room.id} room={room} />
          ))}
        </ul>
      )}
    </>
  );
}

function Row({ room }: { room: RoomRow }) {
  const { settings, to } = usePanel();
  const now = useServerNow();
  const left = Math.max(0, room.expiresAt - now);
  const total = Math.max(settings.roomMinutes * 60_000, left);
  const low = left < Math.min(5 * 60_000, total / 3);
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={to(`rooms/${room.id}`)} className="grid items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-surface sm:grid-cols-[10rem_1fr_auto]">
        <span>
          <span className="block font-mono font-semibold">{room.code}</span>
          <span className="text-sm text-muted">Opened {timeOfDay(room.createdAt)}</span>
        </span>
        <span className="flex items-center gap-3">
          <Ticks totalMs={total} leftMs={left} low={low} className="h-4 w-full max-w-56 gap-[2px]" />
          <span className={`text-sm font-semibold tabular-nums ${low ? "text-flag" : ""}`}>{clock(left)}</span>
        </span>
        <span className="flex gap-x-5 text-sm tabular-nums sm:justify-end">
          <span>
            {room.online} of {room.people} here
          </span>
          <span className="text-muted">{count(room.messages, "message")}</span>
          <span className="text-muted">{count(room.files, "file")}</span>
        </span>
      </Link>
    </li>
  );
}
