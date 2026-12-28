"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, messageOf } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import { saveName, savedName } from "@/lib/my-name";
import { MAX_NAME } from "@/lib/types";
import type { Me } from "./sharing-point";
import { TopBar } from "./top-bar";

export function JoinRoom({ code, onJoined, onClosed }: { code: string; onJoined: (me: Me) => void; onClosed: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useKeepOpen(busy);

  useEffect(() => setName(savedName()), []);

  async function join(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const me = await api<Me>(`/api/rooms/${code}/join`, "POST", { name });
      saveName(me.name);
      onJoined(me);
    } catch (e) {
      if (e instanceof ApiError && e.status === 410) return onClosed();
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="text-3xl leading-tight font-extrabold text-balance">Join this sharing point</h1>
        <p className="mt-2 font-mono text-lg text-muted">{code}</p>
        <form onSubmit={join} className="mt-8">
          <label htmlFor="name" className="mb-2 block font-semibold">
            Your name
          </label>
          <input
            id="name"
            className="field min-h-13 text-lg"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME}
            autoComplete="nickname"
            autoFocus
          />
          {error && (
            <p role="alert" className="mt-2 text-flag">
              {error}
            </p>
          )}
          <button type="submit" className="btn-action mt-5 min-h-13 w-full text-lg" disabled={busy || !name.trim()}>
            {busy ? "Joining" : "Join"}
          </button>
        </form>
      </main>
    </div>
  );
}
