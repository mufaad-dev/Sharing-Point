"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { parseRoomCode } from "@/lib/room-code";

export function EnterCode() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = parseRoomCode(value);
    if (code) router.push(`/s/${code}`);
    else setError("That isn't a sharing point code. It looks like abc-defg-hjk.");
  }

  return (
    <form onSubmit={submit} className="w-full sm:max-w-xs" noValidate>
      <div className="flex gap-2">
        <input
          className="field min-h-13 text-lg"
          placeholder="Enter a code or link"
          aria-label="Sharing point code or link"
          aria-invalid={!!error}
          aria-describedby={error ? "code-error" : undefined}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
        />
        <button type="submit" className="btn-quiet min-h-13 px-5 text-lg" disabled={!value.trim()}>
          Join
        </button>
      </div>
      {error && (
        <p id="code-error" role="alert" className="mt-2 text-flag">
          {error}
        </p>
      )}
    </form>
  );
}
