import { styleVars, themeVars } from "@/lib/theme";
import { Dial } from "./dial";

/** The home page in miniature, following the form next to it as you type. */
export function SitePreview({
  siteName,
  logo,
  showName,
  headline,
  description,
  accent,
  base,
  mode,
  roomMinutes,
  fileMinutes,
}: {
  siteName: string;
  logo: string | null;
  showName: boolean;
  headline: string;
  description: string;
  accent: string;
  base: string;
  mode: "dark" | "light";
  roomMinutes: number;
  fileMinutes: number;
}) {
  return (
    <div
      style={styleVars(themeVars(accent, base)[mode])}
      className="overflow-hidden rounded-xl border border-line bg-ground text-text"
      role="img"
      aria-label={`Preview of the home page, ${mode} theme`}
    >
      <div className="flex items-center gap-2 px-5 pt-4 text-sm font-bold">
        {logo ? (
          <img src={logo} alt="" className="h-6 w-auto max-w-28 object-contain object-left" />
        ) : (
          <svg viewBox="4 6 24 19" className="h-3.5 w-auto shrink-0">
            <path
              d="M5.5 20.5l4-.9M8.6 11.8l3.2 2.6M16 8v4.2M23.4 11.8l-3.2 2.6M26.5 20.5l-4-.9"
              stroke="var(--tick)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="16" cy="22" r="2.6" fill="var(--text)" />
          </svg>
        )}
        {(showName || !logo) && <span className="truncate">{siteName || "Your project"}</span>}
      </div>
      <div className="grid grid-cols-[1.35fr_1fr] items-center gap-4 px-5 pt-5 pb-6">
        <div className="min-w-0">
          <p className="text-xl leading-[1.12] font-extrabold tracking-[-0.01em] text-balance break-words">{headline}</p>
          <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted">{description}</p>
          <span className="mt-3.5 inline-block rounded-md bg-action px-3 py-1.5 text-xs font-semibold text-on-action">Start sharing</span>
        </div>
        <Dial minutes={roomMinutes} fileMinutes={fileMinutes} value={roomMinutes} />
      </div>
    </div>
  );
}
