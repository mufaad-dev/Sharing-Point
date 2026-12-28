"use client";

import { Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { messageOf } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import { clock, extension, fileSize, nameList } from "@/lib/format";
import type { LocalCopy } from "@/lib/local-files";
import { useServerNow } from "@/lib/server-clock";
import { downloadFile } from "@/lib/transfer";
import type { FileView, PersonView } from "@/lib/types";
import type { Me } from "../sharing-point";
import { Ticks } from "../ticks";
import { Progress } from "./progress";

interface Props {
  code: string;
  file: FileView;
  mine: boolean;
  author: string;
  authorId: string;
  people: PersonView[];
  me: Me;
  fileMinutes: number;
  /** This device's own copy. When it exists, the card opens it and never asks the server. */
  copy?: LocalCopy;
  onSaved: (fileId: string, blob: Blob, name: string, mime: string) => void;
}

export function FileCard({ code, file, mine, author, authorId, people, me, fileMinutes, copy, onSaved }: Props) {
  const now = useServerNow();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notKept, setNotKept] = useState(false);
  useKeepOpen(progress !== null || notKept);

  const total = fileMinutes * 60_000;
  const left = file.expiresAt - now;
  const onServer = file.status === "AVAILABLE" && left > 0;

  async function download() {
    setError("");
    setProgress(0);
    try {
      const { blob, kept } = await downloadFile(code, file, setProgress);
      setNotKept(!kept);
      onSaved(file.id, blob, file.name, file.mime);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setProgress(null);
    }
  }

  const openProps = copy && {
    href: copy.href,
    ...(copy.viewable ? { target: "_blank", rel: "noopener" } : { download: copy.name }),
  };

  const heading = (
    <>
      <FileBadge name={file.name} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 leading-snug font-semibold break-words">{file.name}</span>
        <span className="text-sm text-muted">{fileSize(file.size)}</span>
      </span>
    </>
  );

  return (
    <div className={`w-full max-w-sm rounded-2xl p-4 ${mine ? "rounded-tr-sm bg-mine" : "rounded-tl-sm bg-surface"}`}>
      {openProps ? (
        <a
          {...openProps}
          className="group -m-1 block rounded-xl p-1"
          title={copy.viewable ? "Open from this device" : "Save from this device"}
        >
          {/* A plain img: this is a blob: URL, so next/image has nothing to optimise. */}
          {copy.isImage && <img src={copy.href} alt="" className="mb-3 max-h-56 w-full rounded-lg object-cover" />}
          <span className="flex items-center gap-3">
            {heading}
            <span className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-semibold group-hover:bg-raised">
              {copy.viewable ? <ExternalLink className="size-4" aria-hidden /> : <Download className="size-4" aria-hidden />}
              <span className="translate-y-px">{copy.viewable ? "Open" : "Save"}</span>
            </span>
          </span>
        </a>
      ) : (
        <div className="flex items-center gap-3">{heading}</div>
      )}

      {progress !== null ? (
        <Progress
          value={progress}
          label={progress < 1 ? `Downloading, ${Math.floor(progress * 100)}%` : "Checking the file arrived intact"}
        />
      ) : (
        <>
          {onServer && !(copy && !mine) && (
            <div className="mt-3 flex items-center gap-3">
              <Ticks totalMs={total} leftMs={left} low={left < 60_000} className="h-4 w-14 gap-[5px]" />
              <p className={`text-sm tabular-nums ${left < 60_000 ? "text-flag" : ""}`}>
                {mine ? `${clock(left)} left for them to download` : `${clock(left)} left to download`}
              </p>
            </div>
          )}
          {onServer && !copy && (
            <button type="button" className="btn-action mt-3 w-full" onClick={download}>
              <Download className="size-4" aria-hidden />
              <span className="translate-y-px">Download</span>
            </button>
          )}
          <Outcome {...{ file, mine, author, authorId, people, me, onServer, hasCopy: !!copy, notKept }} />
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-flag">
          {error}
        </p>
      )}
    </div>
  );
}

function Outcome({
  file,
  mine,
  author,
  authorId,
  people,
  me,
  onServer,
  hasCopy,
  notKept,
}: Pick<Props, "file" | "mine" | "author" | "authorId" | "people" | "me"> & { onServer: boolean; hasCopy: boolean; notKept: boolean }) {
  const line = (text: string, good = false) => <p className={`mt-3 text-sm leading-snug ${good ? "text-ok" : "text-muted"}`}>{text}</p>;

  const got = new Set(file.receivedBy.map((p) => p.id));
  const receivers = nameList(file.receivedBy.map((p) => people.find((now) => now.id === p.id)?.name ?? p.name));

  if (mine) {
    if (file.status === "DOWNLOADED") return line(`${receivers} downloaded it. Removed from the server.`, true);
    if (!onServer) return line(got.size ? `Expired and removed from the server. ${receivers} downloaded it.` : "Expired and removed from the server. Nobody downloaded it.");
    const waiting = people.filter((p) => p.id !== authorId && !got.has(p.id)).map((p) => p.name);
    return got.size ? line(`${receivers} downloaded it.${waiting.length ? ` Waiting for ${nameList(waiting)}.` : ""}`) : null;
  }
  if (hasCopy) {
    if (onServer)
      return line(
        notKept
          ? "Saved to your Downloads folder. This browser won't keep a copy for the chat, so save it before you close this tab."
          : "Saved on this device.",
        true,
      );
    return line("Saved on this device. Removed from the server.", true);
  }
  if (onServer) return null;
  if (got.has(me.id)) return line("You downloaded this. Look in your Downloads folder.");
  if (file.status === "DOWNLOADED") return line(`Everyone who was here downloaded it, so it's off the server. Ask ${author} to send it again.`);
  return line(`Expired and removed from the server. Ask ${author} to send it again.`);
}

export function FileBadge({ name }: { name: string }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-raised text-sm font-bold" aria-hidden>
      <span className="translate-y-px">{extension(name).slice(0, 4) || "file"}</span>
    </span>
  );
}
