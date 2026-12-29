import "server-only";
import type { Message, Participant, SharedFile, Voice } from "@/generated/prisma/client";
import type { FileView, MessageView, PersonView, Snapshot, VoiceView } from "@/lib/types";
import { isOnline } from "./bus";
import { db } from "./db";

/** What has to be loaded along with a file to show who has it. */
export const FILE_PARTS = {
  downloads: { where: { verifiedAt: { not: null } }, orderBy: { verifiedAt: "asc" }, select: { participant: { select: { id: true, name: true } } } },
} as const;

type LoadedFile = SharedFile & { downloads: { participant: Pick<Participant, "id" | "name"> }[] };

export const fileView = (f: LoadedFile): FileView => ({
  id: f.id,
  name: f.name,
  mime: f.mime,
  size: f.size,
  status: f.status,
  expiresAt: f.expiresAt.getTime(),
  receivedBy: f.downloads.map((d) => d.participant),
});

export const voiceView = (v: Voice): VoiceView => ({
  id: v.id,
  ms: v.durationMs,
  levels: v.levels,
  expiresAt: v.expiresAt.getTime(),
  // Only an admin can remove one before its time.
  gone: v.removedAt && (v.removedAt < v.expiresAt ? "deleted" : "expired"),
});

/** What has to be loaded along with a message to show it. */
export const MESSAGE_PARTS = { author: { select: { name: true } }, file: { include: FILE_PARTS }, voice: true } as const;

type LoadedMessage = Message & { author: Pick<Participant, "name">; file: LoadedFile | null; voice: Voice | null };

export const messageView = (m: LoadedMessage): MessageView => ({
  id: m.id,
  kind: m.kind,
  body: m.body,
  language: m.language,
  createdAt: m.createdAt.getTime(),
  authorId: m.authorId,
  authorName: m.author.name,
  file: m.file && fileView(m.file),
  voice: m.voice && voiceView(m.voice),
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
      include: MESSAGE_PARTS,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  if (!room) return null;
  return { now: Date.now(), expiresAt: room.expiresAt.getTime(), people, messages: messages.map(messageView) };
}
