"use client";

import { Check, Link2, Pencil, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent } from "react";
import { messageOf } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { saveName } from "@/lib/my-name";
import type { Ask } from "@/lib/socket";
import { MAX_NAME, type PersonView, type RoomToServer } from "@/lib/types";
import { useBrand } from "../brand";
import type { Me } from "../sharing-point";

export function SidePanel({ code, me, people, ask }: { code: string; me: Me; people: PersonView[]; ask: Ask<RoomToServer> }) {
  const { adminNotice } = useBrand();
  return (
    <div className="p-6">
      <h2 className="text-lg font-bold">Invite someone</h2>
      <Invite code={code} />
      <h2 className="mt-8 text-lg font-bold">People</h2>
      <ul className="mt-2">
        {people.map((person) => (
          <li key={person.id} className="flex min-h-11 items-center gap-3">
            <span className={`size-2.5 shrink-0 rounded-full ${person.online ? "bg-ok" : "border-2 border-muted"}`} aria-hidden />
            <span className="sr-only">{person.online ? "Here:" : "Away:"}</span>
            {person.id === me.id ? (
              <MyName ask={ask} name={person.name} />
            ) : (
              <span className={`min-w-0 truncate ${person.online ? "" : "text-muted"}`}>
                {person.name}
                {person.isOwner && <span className="text-muted"> (created this)</span>}
              </span>
            )}
          </li>
        ))}
      </ul>
      {adminNotice && <p className="mt-6 border-t border-line pt-4 text-sm leading-relaxed text-muted">The admin of this site can see what&apos;s shared here.</p>}
    </div>
  );
}

export function Invite({ code }: { code: string }) {
  const { siteName } = useBrand();
  const [link, setLink] = useState("");
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const url = `${location.origin}/s/${code}`;
    setLink(url);
    setCanShare(!!navigator.share && matchMedia("(pointer: coarse)").matches);
    QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(setQr);
  }, [code]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <>
      <p className="mt-1 text-muted">Scan this, or send the link.</p>
      <div
        role="img"
        aria-label="QR code for this sharing point"
        className="mt-4 aspect-square w-44 overflow-hidden rounded-xl bg-white"
        dangerouslySetInnerHTML={{ __html: qr }}
      />
      <p className="mt-4 font-mono text-sm break-all text-muted">{link.replace(/^https?:\/\//, "")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-quiet" onClick={async () => setCopied(await copyText(link))}>
          {copied ? <Check className="size-4 text-ok" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
          <span className="translate-y-px">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare && (
          <button
            type="button"
            className="btn-quiet"
            onClick={() => navigator.share({ title: siteName, url: link }).catch(() => {})}
          >
            <Share2 className="size-4" aria-hidden />
            <span className="translate-y-px">Send link</span>
          </button>
        )}
      </div>
    </>
  );
}

function MyName({ ask, name }: { ask: Ask<RoomToServer>; name: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = String(new FormData(event.currentTarget).get("name")).trim();
    if (!next || next === name) return setEditing(false);
    try {
      await ask("rename", { name: next });
      saveName(next);
      setEditing(false);
      setError("");
    } catch (e) {
      setError(messageOf(e));
    }
  }

  if (!editing) {
    return (
      <>
        <span className="min-w-0 truncate">
          {name} <span className="text-muted">(you)</span>
        </span>
        <button type="button" className="btn-icon -my-1 ml-auto" onClick={() => setEditing(true)} aria-label="Change your name">
          <Pencil className="size-4" aria-hidden />
        </button>
      </>
    );
  }
  return (
    <form onSubmit={save} className="flex-1 py-1">
      <div className="flex gap-2">
        <input name="name" className="field" defaultValue={name} maxLength={MAX_NAME} aria-label="Your name" autoFocus />
        <button type="submit" className="btn-quiet">
          Save
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-flag">
          {error}
        </p>
      )}
    </form>
  );
}
