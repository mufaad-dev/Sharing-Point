import type { Metadata } from "next";
import { Closed } from "@/components/closed";
import { SharingPoint } from "@/components/sharing-point";
import { parseRoomCode } from "@/lib/room-code";
import { limits } from "@/server/config";
import { findOpenRoom } from "@/server/rooms";
import { currentParticipant } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const code = parseRoomCode((await params).code);
  const room = code && (await findOpenRoom(code));
  if (!room) return <Closed code={code ?? undefined} />;

  const me = await currentParticipant(room);
  if (me?.removedAt) return <Closed code={room.code} ending="removed" />;
  return (
    <SharingPoint key={room.id} code={room.code} limits={limits()} initialMe={me && { id: me.id, name: me.name, isOwner: me.isOwner }} />
  );
}
