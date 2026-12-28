import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Unlock } from "@/components/unlock";
import { parseRoomCode } from "@/lib/room-code";
import { mayEnter } from "@/server/site-lock";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The gate sends visitors here while the site is locked, with the page they wanted in `?to=`. */
export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ to?: string | string[] }> }) {
  const { to } = await searchParams;
  const room = parseRoomCode(/^\/s\/([^/]+)$/.exec(String(to))?.[1] ?? "");
  const next = room ? `/s/${room}` : "/";
  if (mayEnter({ cookie: (await headers()).get("cookie") ?? "" })) redirect(next);
  return <Unlock next={next} />;
}
