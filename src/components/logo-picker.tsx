"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

export interface PickedLogo {
  /** What the server wants: the file as base64. */
  base64: string;
  /** What the page shows meanwhile. */
  preview: string;
}

const MAX = 2 * 1024 * 1024;

function read(file: File) {
  return new Promise<PickedLogo>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const preview = String(reader.result);
      resolve({ preview, base64: preview.slice(preview.indexOf(",") + 1) });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function LogoPicker({ current, onPick }: { current: string | null; onPick: (logo: PickedLogo | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);

  async function take(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return setError("Use a PNG, JPG, WebP or SVG image.");
    if (file.size > MAX) return setError("Use a logo under 2 MB.");
    setError("");
    try {
      onPick(await read(file));
    } catch {
      setError("That file couldn't be read. Try another.");
    }
  }

  const drag = (inside: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(inside);
  };

  return (
    <div>
      <div
        className={`flex min-h-20 items-center gap-4 rounded-lg border border-dashed p-3 ${over ? "border-tick bg-raised" : "border-line bg-surface"}`}
        onDragOver={drag(true)}
        onDragLeave={drag(false)}
        onDrop={(e) => {
          drag(false)(e);
          void take(e.dataTransfer.files[0]);
        }}
      >
        {current && <img src={current} alt="Your logo" className="h-12 w-auto max-w-40 object-contain" />}
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className="btn-quiet" onClick={() => input.current?.click()}>
          <ImageUp className="size-4" aria-hidden />
          <span className="translate-y-px">{current ? "Replace logo" : "Upload a logo"}</span>
        </button>
        {current ? (
          <button type="button" className="btn-icon ml-auto" onClick={() => onPick(null)} aria-label="Remove the logo" title="Remove the logo">
            <Trash2 className="size-5" aria-hidden />
          </button>
        ) : (
          <span className="text-sm text-muted max-sm:hidden">or drop it here</span>
        )}
      </div>
      <p className={`mt-2 text-sm ${error ? "text-flag" : "text-muted"}`} role={error ? "alert" : undefined}>
        {error || "PNG, JPG, WebP or SVG, up to 2 MB. It also becomes the browser tab icon."}
      </p>
    </div>
  );
}
