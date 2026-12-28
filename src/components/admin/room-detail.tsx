"use client";

import { ArrowLeft, Download, RotateCw, Trash2, UserX } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { messageOf } from "@/lib/api";
import { clock, fileSize, minutesLabel, nameList, timeOfDay } from "@/lib/format";
import { useServerNow } from "@/lib/server-clock";
import type { AdminPerson, AdminRoom, FileView, MessageView, VoiceView } from "@/lib/types";
import { Alert } from "../form";
import { CodeBlock } from "../room/code-block";
import { FileBadge } from "../room/file-card";
import { VoicePlayer } from "../room/voice-player";
import { Ticks } from "../ticks";
import { useLive } from "./live";
import { usePanel } from "./shell";
import { ConfirmButton, PageTitle } from "./ui";

export function RoomDetail({ roomId }: { roomId: string }) {
  const { room, watch } = useLive();
  const { to } = usePanel();

  useEffect(() => {
    watch(roomId);
    return () => watch(null);
  }, [roomId, watch]);

  const back = (
    <Link href={to("rooms")} className="-ml-1 inline-flex min-h-11 items-center gap-2 font-semibold text-muted hover:text-text">
      <ArrowLeft className="size-4" aria-hidden />
      <span className="translate-y-px">All rooms</span>
    </Link>
  );

  if (room === undefined) return back;
  if (room === null) {
    return (
      <>
        {back}
        <div className="mt-4">
          <PageTitle title="This room has closed">Its chat, people and files have been deleted.</PageTitle>
        </div>
      </>
    );
  }
  return (
    <>
      {back}
      <Head room={room} />
      <div className="mt-8 grid items-start gap-x-10 gap-y-8 xl:grid-cols-[1fr_18rem]">
        <section aria-label="Chat" className="min-w-0 xl:order-none">
          <h2 className="text-xl font-bold">Chat</h2>
          {room.messages.length === 0 ? (
            <p className="mt-3 text-muted">Nothing has been shared yet.</p>
          ) : (
            <ol className="mt-4 space-y-5">
              {room.messages.map((message) => (
                <Entry key={message.id} message={message} room={room} />
              ))}
            </ol>
          )}
        </section>
        <section aria-label="People" className="min-w-0 max-xl:row-start-1">
          <h2 className="text-xl font-bold">People</h2>
          <ul className="mt-2 divide-y divide-line">
            {room.people.map((person) => (
              <Person key={person.id} person={person} roomId={room.id} />
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Head({ room }: { room: AdminRoom }) {
  const { act } = useLive();
  const { settings } = usePanel();
  const now = useServerNow();
  const [error, setError] = useState("");
  const left = Math.max(0, room.expiresAt - now);
  const total = Math.max(settings.roomMinutes * 60_000, left);
  const low = left < Math.min(5 * 60_000, total / 3);
  return (
    <header className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-mono text-3xl font-bold">{room.code}</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              setError("");
              act({ do: "renew-room", roomId: room.id }).catch((e) => setError(messageOf(e)));
            }}
            title={`Set the time left back to ${minutesLabel(settings.roomMinutes)}`}
          >
            <RotateCw className="size-4" aria-hidden />
            <span className="translate-y-px">Renew expiry</span>
          </button>
          <ConfirmButton
            label={
              <>
                <Trash2 className="size-4" aria-hidden />
                <span className="translate-y-px">Delete room</span>
              </>
            }
            confirm="Delete it and its chat"
            onConfirm={() => act({ do: "close-room", roomId: room.id })}
          />
        </div>
      </div>
      <div className="mt-5 flex items-center gap-4">
        <Ticks totalMs={total} leftMs={left} low={low} className="h-5 flex-1 gap-[2px] sm:gap-1" />
        <p role="timer" className={`shrink-0 tabular-nums ${low ? "text-flag" : ""}`}>
          <span className="text-lg font-bold">{clock(left)}</span> <span className="text-sm">left</span>
        </p>
      </div>
      <Alert>{error}</Alert>
    </header>
  );
}

function Person({ person, roomId }: { person: AdminPerson; roomId: string }) {
  const { act } = useLive();
  const tabs = person.connections.length;
  const state = person.removed
    ? "Removed by an admin"
    : tabs > 0
      ? `Connected since ${timeOfDay(Math.min(...person.connections.map((c) => c.since)))}${tabs > 1 ? `, ${tabs} tabs` : ""}`
      : "Not connected";
  return (
    <li className="py-3">
      <p className="flex items-center gap-2.5">
        <span className={`size-2.5 shrink-0 rounded-full ${tabs > 0 ? "bg-ok" : "border-2 border-muted"}`} aria-hidden />
        <span className={`min-w-0 truncate font-semibold ${person.removed ? "text-muted line-through" : ""}`}>{person.name}</span>
        {person.isOwner && <span className="shrink-0 text-sm text-muted">created this</span>}
      </p>
      <p className="mt-1 pl-5 text-sm leading-relaxed text-muted">
        {state}
        <br />
        {person.device}
        {person.ip && (
          <>
            , <span className="font-mono">{person.connections[0]?.ip ?? person.ip}</span>
          </>
        )}
      </p>
      {!person.removed && (
        <div className="mt-1 pl-2">
          <ConfirmButton
            quiet
            accessibleLabel={`Remove ${person.name}`}
            label={
              <>
                <UserX className="size-4" aria-hidden />
                <span className="translate-y-px">Remove</span>
              </>
            }
            confirm="Remove from room"
            onConfirm={() => act({ do: "remove-person", roomId, personId: person.id })}
          />
        </div>
      )}
    </li>
  );
}

function Entry({ message, room }: { message: MessageView; room: AdminRoom }) {
  return (
    <li>
      <p className="mb-1 text-sm text-muted">
        <span className="font-semibold text-text">{message.authorName}</span> {timeOfDay(message.createdAt)}
      </p>
      {message.file ? (
        <File file={message.file} roomId={room.id} />
      ) : message.voice ? (
        <Voice voice={message.voice} author={message.authorName} roomId={room.id} />
      ) : message.kind === "CODE" ? (
        <CodeBlock code={message.body} language={message.language} />
      ) : (
        <p className="leading-relaxed break-words whitespace-pre-wrap">{message.body}</p>
      )}
    </li>
  );
}

function Voice({ voice, author, roomId }: { voice: VoiceView; author: string; roomId: string }) {
  const { act } = useLive();
  const left = voice.expiresAt - useServerNow();
  if (voice.gone === "deleted") return <p className="text-muted">Voice message, deleted by an admin.</p>;
  if (voice.gone || left <= 0) return <p className="text-muted">Voice message, expired and removed from the server.</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-surface p-4">
      <div className="min-w-0 max-w-sm flex-1 basis-56">
        <VoicePlayer src={`/api/admin/voice/${voice.id}`} ms={voice.ms} levels={voice.levels} label={`${author}'s voice message`} />
        <p className="mt-1.5 text-sm text-muted tabular-nums">On the server for {clock(left)} more.</p>
      </div>
      <div className="ml-auto">
        <ConfirmButton
          quiet
          accessibleLabel={`Delete ${author}'s voice message`}
          label={
            <>
              <Trash2 className="size-4" aria-hidden />
              <span className="translate-y-px">Delete</span>
            </>
          }
          confirm="Delete voice message"
          onConfirm={() => act({ do: "delete-voice", roomId, voiceId: voice.id })}
        />
      </div>
    </div>
  );
}

function File({ file, roomId }: { file: FileView; roomId: string }) {
  const { act } = useLive();
  const now = useServerNow();
  const left = file.expiresAt - now;
  const onServer = file.status === "AVAILABLE" && left > 0;
  const receivers = nameList(file.receivedBy.map((p) => p.name));
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-surface p-4">
      <FileBadge name={file.name} />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold break-words">{file.name}</p>
        <p className="text-sm text-muted">
          {fileSize(file.size)}.{" "}
          {onServer
            ? `On the server for ${clock(left)} more, or until everyone has it.`
            : file.status === "DOWNLOADED"
              ? "Everyone has it. Removed from the server."
              : "Expired and removed from the server."}{" "}
          {receivers ? `Downloaded by ${receivers}.` : onServer ? "" : "Nobody downloaded it."}
        </p>
      </div>
      {onServer && (
        <div className="flex flex-wrap gap-1">
          <a href={`/api/admin/files/${file.id}`} download className="btn-icon w-auto gap-2 px-3 text-sm font-semibold">
            <Download className="size-4" aria-hidden />
            <span className="translate-y-px">Download</span>
          </a>
          <ConfirmButton
            quiet
            accessibleLabel={`Delete ${file.name}`}
            label={
              <>
                <Trash2 className="size-4" aria-hidden />
                <span className="translate-y-px">Delete</span>
              </>
            }
            confirm="Delete file"
            onConfirm={() => act({ do: "delete-file", roomId, fileId: file.id })}
          />
        </div>
      )}
    </div>
  );
}
