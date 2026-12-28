"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, messageOf } from "@/lib/api";
import { SiteName } from "../brand";
import { Alert, PasswordField, TextField } from "../form";
import { ThemeToggle } from "../theme-toggle";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [insecure, setInsecure] = useState(false);

  useEffect(() => setInsecure(!isSecureContext), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/session", "POST", { email, password });
      location.reload();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <SiteName />
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="text-3xl leading-tight font-extrabold">Admin sign-in</h1>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" required autoFocus />
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" required />
          <Alert>{error}</Alert>
          <button type="submit" className="btn-action min-h-13 w-full text-lg" disabled={busy}>
            {busy ? "Signing in" : "Sign in"}
          </button>
        </form>
        {insecure && (
          <p className="mt-6 text-sm leading-relaxed text-muted">
            This address has no HTTPS, so your password travels unencrypted. Once the domain has HTTPS, sign in there instead.
          </p>
        )}
      </main>
    </div>
  );
}
