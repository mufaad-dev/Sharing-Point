import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Login } from "@/components/admin/login";
import { Shell } from "@/components/admin/shell";
import { currentSession } from "@/server/admin-auth";
import { adminSettings } from "@/server/admin-views";
import { isInstalled, settings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** The admin panel, at whichever address the admin gave it. Any other single-word address is a 404. */
export default async function PanelLayout({ params, children }: { params: Promise<{ panel: string }>; children: React.ReactNode }) {
  if (!isInstalled() || (await params).panel !== settings().adminPath) notFound();
  const session = await currentSession();
  if (!session) return <Login />;
  return (
    <Shell initial={adminSettings()} email={session.admin.email}>
      {children}
    </Shell>
  );
}
