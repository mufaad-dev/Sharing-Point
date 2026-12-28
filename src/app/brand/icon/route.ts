import { themeVars } from "@/lib/theme";
import { settings } from "@/server/settings";

export const dynamic = "force-dynamic";

/** The browser tab icon when there is no logo: the meter, in the site's own colors. */
export function GET() {
  const { ground, tick, text } = themeVars(settings().accentColor, settings().baseColor).dark;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${ground}"/><g stroke="${tick}" stroke-width="3" stroke-linecap="round"><path d="M5.5 20.5l4 -.9M8.6 11.8l3.2 2.6M16 8v4.2M23.4 11.8l-3.2 2.6M26.5 20.5l-4 -.9"/></g><circle cx="16" cy="22" r="2.6" fill="${text}"/></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}
