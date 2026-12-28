"use client";

import { useState, type FormEvent } from "react";
import { api, messageOf } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import { SiteName } from "./brand";
import { Alert, PasswordField } from "./form";
import { ThemeToggle } from "./theme-toggle";

export function Unlock({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useKeepOpen(busy);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/unlock", "POST", { password });
      location.replace(next);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <SiteName />
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="text-3xl leading-tight font-extrabold text-balance">This site needs a password</h1>
        <p className="mt-3 leading-relaxed text-pretty text-muted">
          {next === "/" ? "Enter it to go on." : "Enter it to go on to the sharing point you were invited to."} If you don&apos;t have it, ask the
          person who sent you here.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" required autoFocus />
          <Alert>{error}</Alert>
          <button type="submit" className="btn-action min-h-13 w-full text-lg" disabled={busy}>
            {busy ? "Checking" : "Continue"}
          </button>
        </form>
      </main>
    </div>
  );
}
