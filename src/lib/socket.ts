"use client";

import { io, type Socket } from "socket.io-client";
import { ApiError, OFFLINE } from "./api";
import { LOOK } from "./app-update";
import type { Ack, Reply } from "./types";

/**
 * Opens a channel to the server. Starts with a WebSocket and falls back to plain requests where
 * a network blocks those. After a drop it keeps trying, every half second at first, then every 5.
 */
export function openChannel<In extends object, Out extends object>(channel: "/room" | "/panel", auth: object = {}): Socket<In, Out> {
  const socket = io(channel, {
    auth,
    forceNew: true,
    transports: ["websocket", "polling"],
    tryAllTransports: true,
    timeout: 10_000,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5_000,
  });
  // The server may have been restarted with a new version.
  socket.io.on("reconnect", () => dispatchEvent(new Event(LOOK)));
  return socket as unknown as Socket<In, Out>;
}

export type Ask<Out> = <E extends keyof Out>(event: E, data: Payload<Out[E]>) => Promise<Answer<Out[E]>>;
type Payload<F> = F extends (data: infer D, reply: never) => void ? D : never;
type Answer<F> = F extends (data: never, reply: Reply<infer T>) => void ? T : never;

const ANSWER_WITHIN = 8_000;

/**
 * Sends something and waits for the server's answer. If the connection drops halfway it waits for
 * it to come back and sends again, so everything asked here has to be safe to receive twice.
 */
export function asker<In extends object, Out extends object>(socket: Socket<In, Out>): Ask<Out> {
  return async (event, data) => {
    for (let attempt = 1; ; attempt++) {
      let answer: Ack<unknown>;
      try {
        answer = await (socket as unknown as Socket).timeout(ANSWER_WITHIN).emitWithAck(event as string, data);
      } catch {
        if (attempt === 3) throw new ApiError(0, OFFLINE);
        await new Promise((r) => setTimeout(r, socket.connected ? 0 : 1_000));
        continue;
      }
      if (!answer.ok) throw new ApiError(answer.status, answer.error);
      return answer.data as never;
    }
  };
}

/** Not crypto.randomUUID: browsers only offer that on HTTPS. */
export const makeNonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
