import "server-only";
import { createHash } from "node:crypto";
import { ImageResponse } from "next/og";
import { themeVars } from "@/lib/theme";
import { readLogoForIcon } from "./logo";
import { settings } from "./settings";

/**
 * The icon on a home screen: the logo, or the meter when there is none, on the site's background.
 * Phones cut "full" ones into their own shape, so everything that matters stays inside a circle.
 */
export const ICONS = {
  "192": { size: 192, full: false },
  "512": { size: 512, full: false },
  "full-192": { size: 192, full: true },
  "full-512": { size: 512, full: true },
  apple: { size: 180, full: true },
} as const;

export type IconKind = keyof typeof ICONS;

export const siteColors = () => {
  const { accentColor, baseColor, defaultTheme } = settings();
  return themeVars(accentColor, baseColor)[defaultTheme === "light" ? "light" : "dark"];
};

/** Changes with everything the icon is made from, so phones notice a new one. */
const version = () => createHash("sha256").update(`${settings().logoFile} ${JSON.stringify(siteColors())}`).digest("hex").slice(0, 12);

export const iconUrl = (kind: IconKind) => `/brand/app-icon/${kind}?v=${version()}`;

const drawn = new Map<string, Promise<Uint8Array>>();

export function appIcon(kind: IconKind) {
  const key = `${version()} ${kind}`;
  let icon = drawn.get(key);
  if (!icon) {
    if (drawn.size >= Object.keys(ICONS).length) drawn.clear(); // The look changed. The old ones won't be asked for again.
    icon = draw(kind);
    drawn.set(key, icon);
  }
  return icon;
}

async function draw(kind: IconKind) {
  const logo = await readLogoForIcon();
  if (logo) {
    try {
      return await render(kind, `data:${logo.type};base64,${Buffer.from(logo.data).toString("base64")}`, logo.ratio);
    } catch (error) {
      console.warn("The logo can't be made into an app icon, so the app uses the standard one.", error);
    }
  }
  const { tick, text } = siteColors();
  const meter = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 6 24 19"><g stroke="${tick}" stroke-width="3" stroke-linecap="round"><path d="M5.5 20.5l4 -.9M8.6 11.8l3.2 2.6M16 8v4.2M23.4 11.8l-3.2 2.6M26.5 20.5l-4 -.9"/></g><circle cx="16" cy="22" r="2.6" fill="${text}"/></svg>`;
  return render(kind, `data:image/svg+xml;base64,${Buffer.from(meter).toString("base64")}`, 24 / 19);
}

async function render(kind: IconKind, src: string, ratio: number) {
  const { size, full } = ICONS[kind];
  // The largest box of the picture's shape that fits in the circle every phone leaves uncut.
  const diagonal = size * (full ? 0.76 : 0.9);
  const height = Math.round(diagonal / Math.hypot(1, ratio));
  const width = Math.round(height * ratio);
  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: siteColors().ground,
        borderRadius: full ? 0 : size * 0.22,
      }}
    >
      <img src={src} alt="" width={width} height={height} style={{ objectFit: "contain" }} />
    </div>,
    { width: size, height: size },
  );
  return new Uint8Array(await image.arrayBuffer());
}
