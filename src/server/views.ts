import "server-only";
import type { Message, Participant, SharedFile } from "@/generated/prisma/client";
import type { FileView, MessageView, PersonView, Snapshot } from "@/lib/types";
import { isOnline } from "./bus";
import { db } from "./db";

export const fileView = (f: SharedFile): FileView => ({
  id: f.id,
  name: f.name,
  mime: f.mime,
  size: f.size,
  status: f.status,
  expiresAt: f.expiresAt.getTime(),
  takenBy: f.takenBy,
});

export const messageView = (m: Message & { author: Pick<Participant, "name">; file: SharedFile | null }): MessageView => ({
  id: m.id,
  kind: m.kind,
  body: m.body,
  language: m.language,
  createdAt: m.createdAt.getTime(),
  authorId: m.authorId,
  authorName: m.author.name,
  file: m.file && fileView(m.file),
});

export async function peopleView(roomId: string): Promise<PersonView[]> {
  const people = await db.participant.findMany({ where: { roomId, removedAt: null }, orderBy: { joinedAt: "asc" } });
  return people.map((p) => ({ id: p.id, name: p.name, isOwner: p.isOwner, online: isOnline(p.id) }));
}

export async function snapshotOf(roomId: string): Promise<Snapshot | null> {
  const [room, people, messages] = await Promise.all([
    db.room.findUnique({ where: { id: roomId } }),
    peopleView(roomId),
    db.message.findMany({
      where: { roomId },
      include: { author: { select: { name: true } }, file: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  if (!room) return null;
  return { now: Date.now(), expiresAt: room.expiresAt.getTime(), people, messages: messages.map(messageView) };
}
