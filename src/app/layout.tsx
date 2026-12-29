import "@fontsource-variable/overpass";
import "@fontsource-variable/overpass-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { AppUpdate } from "@/components/app-update";
import { BrandProvider } from "@/components/brand";
import { ServiceWorker } from "@/components/service-worker";
import { catchInstallPrompt } from "@/lib/install-prompt";
import { themeCss } from "@/lib/theme";
import { iconUrl, siteColors } from "@/server/app-icon";
import { isMainSite } from "@/server/host";
import { hub } from "@/server/hub";
import { logoUrl } from "@/server/logo";
import { isInstalled, settings } from "@/server/settings";

/** Only the site itself can be installed as an app, not the setup or the admin panel on ip:port. */
const canBeApp = async () => isInstalled() && isMainSite((await headers()).get("host") ?? "");

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { siteName, shortDescription, description } = settings();
  const about = description || shortDescription || undefined;
  return {
    title: siteName,
    description: about,
    openGraph: { title: siteName, description: about, siteName, type: "website" },
    icons: { icon: logoUrl() ?? "/brand/icon", apple: iconUrl("apple") },
    manifest: (await canBeApp()) ? "/app.webmanifest" : undefined,
  };
}

export async function generateViewport(): Promise<Viewport> {
  await connection();
  return {
    width: "device-width",
    initialScale: 1,
    interactiveWidget: "resizes-content",
    themeColor: siteColors().ground,
  };
}

// Runs before the first paint, so someone's own choice never flashes the site's default first.
const applyTheme = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // Every page shows what the admin chose, so none can be made ahead of time.
  const { siteName, showName, adminNotice, accentColor, baseColor, defaultTheme } = settings();
  const isApp = await canBeApp();
  const version = hub()?.version;
  return (
    <html lang="en" data-theme={defaultTheme} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss(accentColor, baseColor) }} />
        <script dangerouslySetInnerHTML={{ __html: `${applyTheme};${catchInstallPrompt}` }} />
      </head>
      <body>
        <BrandProvider brand={{ siteName, logoUrl: logoUrl(), showName, adminNotice }}>
          {children}
          {isApp && version && <AppUpdate version={version} />}
        </BrandProvider>
        {isApp && <ServiceWorker />}
      </body>
    </html>
  );
}
