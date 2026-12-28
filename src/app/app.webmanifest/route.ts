import { ICONS, iconUrl, siteColors, type IconKind } from "@/server/app-icon";
import { settings } from "@/server/settings";

export const dynamic = "force-dynamic";

/** What a phone or computer needs to install the site as an app: the admin's name, colors and logo. */
export function GET() {
  const { siteName, shortDescription, description } = settings();
  const { ground } = siteColors();
  const icon = (kind: IconKind) => {
    const { size, full } = ICONS[kind];
    return { src: iconUrl(kind), sizes: `${size}x${size}`, type: "image/png", purpose: full ? "maskable" : "any" };
  };
  const manifest = {
    id: "/",
    name: siteName,
    short_name: siteName,
    description: description || shortDescription || undefined,
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: ground,
    theme_color: ground,
    icons: [icon("192"), icon("512"), icon("full-192"), icon("full-512")],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } });
}
