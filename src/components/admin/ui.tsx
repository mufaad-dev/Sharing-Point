"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { messageOf } from "@/lib/api";
import { Alert } from "../form";

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl leading-tight font-extrabold">{title}</h1>
      {children && <p className="mt-2 max-w-[62ch] leading-relaxed text-pretty text-muted">{children}</p>}
    </header>
  );
}

/** A titled group of settings with its own Save button. */
export function FormSection({
  id,
  title,
  intro,
  onSave,
  action = "Save changes",
  done = "Saved",
  children,
}: {
  id?: string;
  title: string;
  intro?: ReactNode;
  onSave: () => Promise<unknown>;
  action?: string;
  done?: string;
  children: ReactNode;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (state !== "done") return;
    const timer = setTimeout(() => setState("idle"), 3_000);
    return () => clearTimeout(timer);
  }, [state]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("busy");
    setError("");
    try {
      await onSave();
      setState("done");
    } catch (e) {
      setError(messageOf(e));
      setState("idle");
    }
  }

  return (
    <form id={id} onSubmit={submit} className="scroll-mt-6 border-t border-line py-8 first-of-type:border-t-0 first-of-type:pt-0">
      <h2 className="text-xl font-bold">{title}</h2>
      {intro && <p className="mt-1.5 max-w-[62ch] leading-relaxed text-pretty text-muted">{intro}</p>}
      <div className="mt-6 space-y-6">{children}</div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-action" disabled={state === "busy"}>
          {state === "busy" ? "Saving" : action}
        </button>
        <span role="status" className="text-ok">
          {state === "done" && done}
        </span>
        <Alert>{error}</Alert>
      </div>
    </form>
  );
}

/** A button that asks once more, in place, before doing something that can't be undone. */
export function ConfirmButton({
  label,
  confirm,
  onConfirm,
  quiet = false,
  accessibleLabel,
}: {
  label: ReactNode;
  confirm: string;
  onConfirm: () => Promise<unknown>;
  quiet?: boolean;
  accessibleLabel?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      setAsking(false);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  if (!asking) {
    return (
      <button type="button" className={quiet ? "btn-icon w-auto gap-2 px-3 text-sm font-semibold" : "btn-quiet"} onClick={() => setAsking(true)} aria-label={accessibleLabel}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2" onKeyDown={(e) => e.key === "Escape" && setAsking(false)}>
      <button type="button" className="btn-danger" onClick={go} disabled={busy} autoFocus>
        {confirm}
      </button>
      <button type="button" className="btn-quiet" onClick={() => setAsking(false)} disabled={busy}>
        Keep
      </button>
      <Alert>{error}</Alert>
    </span>
  );
}
