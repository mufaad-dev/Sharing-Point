"use client";

import { memo, useEffect, useRef, type ReactNode } from "react";
import { fileSize, minutesLabel, timeOfDay } from "@/lib/format";
import type { Limits, MessageView } from "@/lib/types";
import type { Me } from "../sharing-point";
import { CodeBlock } from "./code-block";
import { FileBadge, FileCard } from "./file-card";
import { Progress } from "./progress";
import { Invite } from "./side-panel";
import { VoiceMessage } from "./voice-message";
import type { useLocalFiles } from "./use-local-files";
import type { useRoom } from "./use-room";

export interface PendingUpload {
  id: number;
  file: File;
  progress: number;
  error?: string;
}

interface Props {
  code: string;
  limits: Limits;
  me: Me;
  room: ReturnType<typeof useRoom>;
  local: ReturnType<typeof useLocalFiles>;
  pending: PendingUpload[];
  onRetry: (upload: PendingUpload) => void;
  onDismiss: (id: number) => void;
}

const placeOf = (el: HTMLElement) => ({ fromEnd: el.scrollHeight - el.scrollTop - el.clientHeight, height: el.clientHeight });

export function MessageList({ code, limits, me, room, local, pending, onRetry, onDismiss }: Props) {
  const box = useRef<HTMLDivElement>(null);
  /** How far the reader is from the newest message, and how high the list was at that moment. */
  const place = useRef({ fromEnd: 0, height: 0 });
  const { messages } = room;
  const content = useRef<HTMLDivElement>(null);
  const lastIsMine = messages.at(-1)?.authorId === me.id;

  const toBottom = () => box.current?.scrollTo({ top: box.current.scrollHeight });

  // Sending something always takes you to it.
  useEffect(() => {
    if (lastIsMine) toBottom();
  }, [messages.length, pending.length, lastIsMine]);

  // Otherwise stay at the bottom as things arrive or change height, unless the reader has scrolled up.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const el = box.current;
      if (!el) return;
      const { fromEnd, height } = place.current;
      if (fromEnd < 120) toBottom();
      // A keyboard opened or closed: what was just above the message box stays there.
      else if (el.clientHeight !== height) el.scrollTop = el.scrollHeight - el.clientHeight - fromEnd;
      place.current = placeOf(el);
    });
    if (box.current) observer.observe(box.current);
    if (content.current) observer.observe(content.current);
    return () => observer.disconnect();
  }, []);

  const names = new Map(room.people.map((p) => [p.id, p.name]));

  return (
    <div
      ref={box}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      onScroll={(e) => {
        const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
        const { height } = place.current;
        // A list that just grew, because a keyboard closed, may be pushed to its end. That isn't the reader scrolling.
        const pushed = clientHeight !== height && scrollTop + clientHeight >= scrollHeight - 1;
        if (!pushed) place.current = { fromEnd: scrollHeight - scrollTop - height, height };
      }}
    >
      <div ref={content} className="min-h-full">
        {room.ready && messages.length === 0 && pending.length === 0 ? (
          <Empty code={code} limits={limits} isOwner={me.isOwner} />
        ) : (
          <ol className="mx-auto flex max-w-3xl flex-col px-4 py-6 sm:px-6" aria-live="polite" aria-relevant="additions">
            {messages.map((message, i) => {
              const previous = messages[i - 1];
              const mine = message.authorId === me.id;
              const author = names.get(message.authorId) ?? message.authorName;
              const continues = previous?.authorId === message.authorId && message.createdAt - previous.createdAt < 3 * 60_000;
              return (
                <li
                  key={message.id}
                  className={`flex flex-col ${mine ? "items-end" : "items-start"} ${continues ? "mt-2" : "mt-6 first:mt-0"}`}
                >
                  {!continues && (
                    <p className="mb-1.5 text-sm text-muted">
                      <span className="font-semibold text-text">{mine ? "You" : author}</span> {timeOfDay(message.createdAt)}
                    </p>
                  )}
                  {message.file ? (
                    <FileCard
                      code={code}
                      file={message.file}
                      mine={mine}
                      author={author}
                      authorId={message.authorId}
                      people={room.people}
                      me={me}
                      fileMinutes={limits.fileMinutes}
                      copy={local.copies.get(message.file.id)}
                      onSaved={local.add}
                    />
                  ) : message.voice ? (
                    <VoiceMessage code={code} voice={message.voice} mine={mine} author={author} />
                  ) : message.kind === "CODE" ? (
                    <CodeBlock code={message.body} language={message.language} />
                  ) : (
                    <TextMessage message={message} mine={mine} />
                  )}
                </li>
              );
            })}
            {pending.map((upload) => (
              <li key={`upload-${upload.id}`} className="mt-2 flex flex-col items-end">
                <Uploading upload={upload} onRetry={onRetry} onDismiss={onDismiss} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Empty({ code, limits, isOwner }: { code: string; limits: Limits; isOwner: boolean }) {
  return (
    <div className="mx-auto flex min-h-[inherit] max-w-md flex-col justify-center px-6 py-8">
      <h1 className="text-2xl leading-tight font-extrabold text-balance">
        {isOwner ? "Your sharing point is open" : "Nothing shared yet"}
      </h1>
      <p className="mt-2 leading-relaxed text-pretty text-muted">
        Type a message, record your voice, paste code, or add files. A file leaves the server after {minutesLabel(limits.fileMinutes)}, or
        sooner once everyone has it. A voice message leaves after {minutesLabel(limits.voiceMinutes)}. The rest of the chat stays until this
        closes.
      </p>
      {isOwner && (
        <div className="mt-6 lg:hidden">
          <Invite code={code} />
        </div>
      )}
    </div>
  );
}

const FENCE = /```([\w+#-]*)\n([\s\S]*?)```/g;
const LINK = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}])/g;

function withLinks(text: string): ReactNode[] {
  return text.split(LINK).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

/** Plain text with clickable links. ``` fences become code blocks, for people who type them out of habit. */
const TextMessage = memo(function TextMessage({ message, mine }: { message: MessageView; mine: boolean }) {
  const parts: ReactNode[] = [];
  const bubble = (text: string, key: number) =>
    text.trim() && (
      <p
        key={key}
        className={`max-w-[min(85%,36rem)] rounded-2xl px-4 py-2.5 leading-relaxed break-words whitespace-pre-wrap ${mine ? "rounded-tr-sm bg-mine" : "rounded-tl-sm bg-surface"}`}
      >
        {withLinks(text.trim())}
      </p>
    );
  let at = 0;
  for (const match of message.body.matchAll(FENCE)) {
    parts.push(bubble(message.body.slice(at, match.index), at));
    parts.push(<CodeBlock key={`code-${match.index}`} code={match[2].replace(/\n$/, "")} language={match[1].toLowerCase() || null} />);
    at = match.index + match[0].length;
  }
  parts.push(bubble(message.body.slice(at), at));
  return <div className={`flex w-full flex-col gap-2 ${mine ? "items-end" : "items-start"}`}>{parts}</div>;
});

function Uploading({
  upload,
  onRetry,
  onDismiss,
}: {
  upload: PendingUpload;
  onRetry: (u: PendingUpload) => void;
  onDismiss: (id: number) => void;
}) {
  const { file, progress, error } = upload;
  return (
    <div className="w-full max-w-sm rounded-2xl rounded-tr-sm bg-mine p-4">
      <div className="flex items-center gap-3">
        <FileBadge name={file.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{file.name}</p>
          <p className="text-sm text-muted">{fileSize(file.size)}</p>
        </div>
        <button type="button" className="btn-quiet px-3" onClick={() => onDismiss(upload.id)}>
          {error ? "Dismiss" : "Cancel"}
        </button>
      </div>
      {error ? (
        <div role="alert" className="mt-3 text-flag">
          <p>{error}</p>
          <button type="button" className="mt-1 font-semibold underline underline-offset-4" onClick={() => onRetry(upload)}>
            Try again
          </button>
        </div>
      ) : (
        <Progress label={progress < 1 ? `Uploading, ${Math.floor(progress * 100)}%` : "Finishing"} value={progress} />
      )}
    </div>
  );
}
