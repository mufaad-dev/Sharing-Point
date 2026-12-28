import "server-only";
import type { RoomEvent } from "@/lib/types";

/**
 * How the rest of the server tells people something happened, without knowing about Socket.IO.
 * realtime.ts plugs itself in here. Held in memory, which is why the app runs as ONE process.
 */
interface Bus {
  deliver: (roomId: string, event: RoomEvent, only?: string) => void;
  changed: (roomId: string) => void;
  online: Map<string, number>; // participant id -> open tabs
}

const store = globalThis as unknown as { __spBus?: Bus };
export const bus: Bus = (store.__spBus ??= { deliver: () => {}, changed: () => {}, online: new Map() });

/** Sends an event to everyone in a room, or to one person in it, and refreshes the admin panel. */
export function publish(roomId: string, event: RoomEvent, onlyParticipant?: string) {
  bus.deliver(roomId, event, onlyParticipant);
  bus.changed(roomId);
}

export function comeOnline(participantId: string) {
  bus.online.set(participantId, (bus.online.get(participantId) ?? 0) + 1);
}

export function goOffline(participantId: string) {
  const left = (bus.online.get(participantId) ?? 1) - 1;
  if (left > 0) bus.online.set(participantId, left);
  else bus.online.delete(participantId);
}

export const isOnline = (participantId: string) => bus.online.has(participantId);
