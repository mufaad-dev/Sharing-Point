import "server-only";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

/** What server.mjs and the app know about each other. server.mjs creates it, start.ts fills in `app`. */
export interface Hub {
  app: null | {
    /** Returns true when it has answered the request itself, false to let Next answer. */
    request(req: IncomingMessage, res: ServerResponse): boolean;
    upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean;
    wantedPorts(): [main: number, previous: number | null];
    announce(): void;
    stop(): Promise<void>;
  };
  /** Different after every build. Empty during development. */
  version: string;
  ports(): number[];
  listen(port: number): Promise<void>;
  close(port: number): void;
}

/** Missing during `next build`, when nothing is being served. */
export const hub = () => (globalThis as unknown as { __spHub?: Hub }).__spHub;
