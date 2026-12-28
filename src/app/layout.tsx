import "@fontsource-variable/overpass";
import "@fontsource-variable/overpass-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { BrandProvider } from "@/components/brand";
import { themeCss, themeVars } from "@/lib/theme";
import { logoUrl } from "@/server/logo";
import { settings } from "@/server/settings";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { siteName, shortDescription, description } = settings();
  const about = description || shortDescription || undefined;
  return {
    title: siteName,
    description: about,
    openGraph: { title: siteName, description: about, siteName, type: "website" },
    icons: { icon: logoUrl() ?? "/brand/icon" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  await connection();
  const { accentColor, baseColor, defaultTheme } = settings();
  return {
    width: "device-width",
    initialScale: 1,
    interactiveWidget: "resizes-content",
    themeColor: themeVars(accentColor, baseColor)[defaultTheme === "light" ? "light" : "dark"].ground,
  };
}

// Runs before the first paint, so someone's own choice never flashes the site's default first.
const applyTheme = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // Every page shows what the admin chose, so none can be made ahead of time.
  const { siteName, showName, adminNotice, accentColor, baseColor, defaultTheme } = settings();
  return (
    <html lang="en" data-theme={defaultTheme} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss(accentColor, baseColor) }} />
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body>
        <BrandProvider brand={{ siteName, logoUrl: logoUrl(), showName, adminNotice }}>{children}</BrandProvider>
      </body>
    </html>
  );
}
