"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

export interface PickedLogo {
  /** What the server wants: the file as base64. */
  base64: string;
  /** The same picture as a PNG, for the app icon. Missing if this browser couldn't draw it. */
  icon?: string;
  /** What the page shows meanwhile. */
  preview: string;
}

const MAX = 2 * 1024 * 1024;

const contentOf = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(",") + 1);

async function read(file: File): Promise<PickedLogo> {
  const preview = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return { preview, base64: contentOf(preview), icon: await drawIcon(preview).catch(() => undefined) };
}

/** As large as an app icon gets, in the logo's own shape. */
async function drawIcon(preview: string) {
  const image = new Image();
  image.src = preview;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) throw new Error("This picture doesn't say how large it is.");
  const scale = 512 / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return contentOf(canvas.toDataURL("image/png"));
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
        {error || "PNG, JPG, WebP or SVG, up to 2 MB. It also becomes the icon in the browser tab and of the app on phones."}
      </p>
    </div>
  );
}
