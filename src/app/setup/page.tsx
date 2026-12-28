import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SetupWizard } from "@/components/setup-wizard";
import { cleanDomain, splitHost } from "@/server/host";
import { isInstalled, settings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set up", robots: { index: false, follow: false } };

export default async function SetupPage() {
  if (isInstalled()) notFound();
  // Opened by name rather than by IP address? Then that's probably the domain.
  const [name] = splitHost((await headers()).get("host") ?? "");
  const { roomMinutes, fileMinutes } = settings();
  return <SetupWizard suggestedDomain={cleanDomain(name) ?? ""} minutes={{ room: roomMinutes, file: fileMinutes }} />;
}
