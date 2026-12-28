"use client";

import { Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { fileSize } from "@/lib/format";
import { keepLocally } from "@/lib/local-files";
import { messageOf } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import { uploadFile } from "@/lib/transfer";
import type { Limits } from "@/lib/types";
import type { Me } from "../sharing-point";
import { Composer } from "./composer";
import { MessageList, type PendingUpload } from "./message-list";
import { RoomHeader } from "./room-header";
import { SidePanel } from "./side-panel";
import { useLocalFiles } from "./use-local-files";
import { useRoom, type Ending } from "./use-room";
import { useVisibleArea } from "./use-visible-area";

export function Room({ code, limits, me, onEnd }: { code: string; limits: Limits; me: Me; onEnd: (ending: Ending) => void }) {
  useVisibleArea();
  const room = useRoom(code, onEnd);
  const local = useLocalFiles(code);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragging, setDragging] = useState(false);
  useKeepOpen(pending.length > 0);
  const cancels = useRef(new Map<number, AbortController>());
  const nextId = useRef(0);

  useEffect(() => {
    const running = cancels.current;
    return () => running.forEach((c) => c.abort());
  }, []);

  const { addMessage } = room;
  const { add: addLocal } = local;

  const send = useCallback(
    async (id: number, file: File) => {
      const update = (change: Partial<PendingUpload>) => setPending((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));
      if (file.size === 0) return update({ error: "This file is empty." });
      if (file.size > limits.maxFileBytes)
        return update({ error: `Files can be up to ${fileSize(limits.maxFileBytes)}. This one is ${fileSize(file.size)}.` });

      const control = new AbortController();
      cancels.current.set(id, control);
      update({ error: undefined, progress: 0 });
      try {
        const message = await uploadFile(code, file, (progress) => update({ progress }), control.signal);
        const sent = message.file!;
        // The sender already has this file, so their card opens their own copy too.
        await keepLocally(code, sent.id, file, sent.name, sent.mime);
        addLocal(sent.id, file, sent.name, sent.mime);
        addMessage(message);
        setPending((all) => all.filter((p) => p.id !== id));
      } catch (error) {
        if ((error as Error).name === "AbortError") setPending((all) => all.filter((p) => p.id !== id));
        else update({ error: messageOf(error) });
      } finally {
        cancels.current.delete(id);
      }
    },
    [code, limits.maxFileBytes, addMessage, addLocal],
  );

  const sendFiles = useCallback(
    (files: File[]) => {
      const added = files.map((file) => ({ id: nextId.current++, file, progress: 0 }));
      setPending((all) => [...all, ...added]);
      added.forEach(({ id, file }) => void send(id, file));
    },
    [send],
  );

  const dismiss = useCallback((id: number) => {
    cancels.current.get(id)?.abort();
    setPending((all) => all.filter((p) => p.id !== id));
  }, []);

  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <div
      className="@container-[size]/room fixed inset-x-0 top-(--visible-top,0px) flex h-(--visible-height,100dvh) flex-col"
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(false);
        sendFiles([...e.dataTransfer.files]);
      }}
    >
      <RoomHeader code={code} limits={limits} me={me} room={room} />
      <div className="flex min-h-0 flex-1">
        <main className="relative flex min-w-0 flex-1 flex-col">
          <MessageList
            code={code}
            limits={limits}
            me={me}
            room={room}
            local={local}
            pending={pending}
            onRetry={(p) => void send(p.id, p.file)}
            onDismiss={dismiss}
          />
          <Composer code={code} ask={room.ask} onSent={addMessage} onFiles={sendFiles} />
          {dragging && (
            <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-tick bg-surface/95">
              <p className="flex items-center gap-3 text-xl font-bold">
                <Upload className="size-6" aria-hidden />
                Drop to share
              </p>
            </div>
          )}
        </main>
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-line lg:block" aria-label="Invite and people">
          <SidePanel code={code} me={me} people={room.people} ask={room.ask} />
        </aside>
      </div>
    </div>
  );
}
