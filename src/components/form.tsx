"use client";

import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { copyText } from "@/lib/copy";

interface FieldProps {
  label: string;
  hint?: ReactNode;
  children: (props: { id: string; "aria-describedby"?: string }) => ReactNode;
}

/** A label, a control and an explanation, tied together for screen readers. */
export function Field({ label, hint, children }: FieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {children({ id, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm leading-relaxed text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

type TextProps = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (value: string) => void;
};

export function TextField({ label, hint, value, onChange, className = "", ...rest }: TextProps) {
  return (
    <Field label={label} hint={hint}>
      {(props) => <input {...props} {...rest} className={`field ${className}`} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export function PasswordField({ label, hint, value, onChange, ...rest }: TextProps) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <div className="relative">
          <input
            {...props}
            {...rest}
            type={shown ? "text" : "password"}
            className="field pr-12"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            className="btn-icon absolute top-0 right-0"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide the password" : "Show the password"}
          >
            {shown ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </button>
        </div>
      )}
    </Field>
  );
}

export function NumberField({
  label,
  hint,
  unit,
  value,
  onChange,
  ...rest
}: Omit<TextProps, "value" | "onChange"> & { unit: string; value: number; onChange: (value: number) => void }) {
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <div className="flex items-center gap-3">
          <input
            {...props}
            {...rest}
            type="number"
            inputMode="numeric"
            className="field w-32 tabular-nums"
            value={Number.isNaN(value) ? "" : value}
            onChange={(e) => onChange(e.target.valueAsNumber)}
          />
          <span className="text-muted">{unit}</span>
        </div>
      )}
    </Field>
  );
}

export function CheckField({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer gap-3">
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-tick" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-sm leading-relaxed text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className="btn-quiet" onClick={async () => setCopied(await copyText(text))}>
      {copied ? <Check className="size-4 text-ok" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span className="translate-y-px">{copied ? "Copied" : label}</span>
    </button>
  );
}

export const Alert = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-flag">
      {children}
    </p>
  ) : null;
