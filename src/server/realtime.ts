import "server-only";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { Server, type DefaultEventsMap, type Namespace, type Socket } from "socket.io";
import { z } from "zod";
import { MAX_CODE, MAX_NAME, MAX_TEXT } from "@/lib/types";
import type { Ack, AdminToClient, AdminToServer, Reply, RoomToClient, RoomToServer } from "@/lib/types";
import { runAction } from "./admin-actions";
import { sessionByToken } from "./admin-auth";
import { adminOverview, adminRoom, type Connection } from "./admin-views";
import { bus, comeOnline, goOffline, publish } from "./bus";
import { clientOf, cookieOf } from "./client";
import { db } from "./db";
import { isMainSite, splitHost } from "./host";
import { closedError, HttpError } from "./http";
import { rateLimit } from "./rate-limit";
import { renewRoom } from "./rooms";
import { cookieName, requireMember } from "./session";
import { lockedError, mayEnter } from "./site-lock";
import { messageView, peopleView, snapshotOf } from "./views";

/**
 * Socket.IO, on the same port as everything else. Two separate channels:
 *  /room   people in a sharing point: chat, presence, renewals, file news
 *  /panel  signed-in admins: the live room list and the room they're looking at
 * Files themselves travel over plain HTTP, which can stream them to and from disk.
 */
interface RoomData {
  roomId: string;
  code: string;
  token: string;
  personId: string;
  ip: string;
  since: number;
}
interface AdminData {
  sessionId: string;
  expiresAt: number;
  watching: string | null;
}
type RoomSocket = Socket<RoomToServer, RoomToClient, DefaultEventsMap, RoomData>;
type AdminSocket = Socket<AdminToServer, AdminToClient, DefaultEventsMap, AdminData>;

interface Live {
  io: Server;
  rooms: Namespace<RoomToServer, RoomToClient, DefaultEventsMap, RoomData>;
  admins: Namespace<AdminToServer, AdminToClient, DefaultEventsMap, AdminData>;
}
const store = globalThis as unknown as { __spLive?: Live };

export function startRealtime() {
  // Socket.IO wants a server to attach to. The real ones can change with the port, so it gets
  // one that never listens, and server.mjs hands it requests through the functions below.
  const io = new Server(createServer(), {
    serveClient: false,
    pingInterval: 20_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 1_000_000,
  });
  const rooms: Live["rooms"] = io.of("/room");
  const admins: Live["admins"] = io.of("/panel");
  store.__spLive = { io, rooms, admins };

  rooms.use((socket, next) => void admit(next, () => admitPerson(socket)));
  rooms.on("connection", (socket) => void welcomePerson(socket));
  admins.use((socket, next) => void admit(next, () => admitAdmin(socket)));
  admins.on("connection", welcomeAdmin);

  bus.deliver = (roomId, event, only) => {
    const target = only ? `person:${only}` : roomId;
    rooms.to(target).emit("event", event);
    if (event.type === "closed" || event.type === "removed") rooms.in(target).disconnectSockets();
  };
  bus.changed = refreshAdmins;
}

export const socketRequest = (req: IncomingMessage, res: ServerResponse) => store.__spLive!.io.engine.handleRequest(req as never, res);
export const socketUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) =>
  store.__spLive!.io.engine.handleUpgrade(req as never, socket, head);

/** Drops the connections without a goodbye, so browsers reconnect as soon as the app is back. */
export const stopRealtime = () => void store.__spLive?.io.engine.close();

export const signOutSockets = (sessionIds: string[]) =>
  sessionIds.forEach((id) => store.__spLive?.admins.in(`session:${id}`).disconnectSockets());

/** After the site is locked or gets a new password: everyone in a room who can't show the password has to leave until they enter it. */
export function sendOutLocked() {
  for (const socket of store.__spLive?.rooms.sockets.values() ?? []) {
    if (mayEnter(socket.request.headers)) continue;
    socket.emit("event", { type: "locked" });
    socket.disconnect();
  }
}

// ---- Shared by both channels ----

async function admit(next: (error?: Error) => void, check: () => Promise<void>) {
  try {
    await check();
    next();
  } catch (error) {
    const { status, message } = describe(error);
    next(Object.assign(new Error(message), { data: { status } }));
  }
}

function describe(error: unknown) {
  if (error instanceof HttpError) return { status: error.status, message: error.message };
  console.error("[socket]", error);
  return { status: 500, message: "Something went wrong on the server. Try again." };
}

/** Browsers let any website open a WebSocket here, so check that ours is the one asking. */
function checkOrigin({ headers }: IncomingMessage) {
  if (!headers.origin) return;
  const origin = URL.canParse(headers.origin) ? new URL(headers.origin).hostname : "";
  if (origin !== splitHost(headers.host ?? "")[0]) throw new HttpError(403, "This request came from another site.");
}

/** Runs a handler and sends its result, or a readable error, back to the browser that asked. */
async function answer<T>(reply: Reply<T>, work: () => Promise<T>) {
  if (typeof reply !== "function") return;
  let result: Ack<T>;
  try {
    result = { ok: true, data: await work() };
  } catch (error) {
    const { status, message } = describe(error);
    result = { ok: false, status, error: message };
  }
  reply(result);
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}

// ---- People in a room ----

async function admitPerson(socket: RoomSocket) {
  checkOrigin(socket.request);
  if (!isMainSite(socket.request.headers.host)) throw new HttpError(403, "This only works on the site's own domain.");
  const code = String(socket.handshake.auth.code ?? "");
  const token = cookieOf(socket.request.headers, cookieName(code));
  if (!mayEnter(socket.request.headers)) throw lockedError();
  const { room, me } = await requireMember(code, token);
  socket.data = { roomId: room.id, code, token, personId: me.id, ip: clientOf(socket.request).ip, since: Date.now() };
}

const hasContent = (s: string) => s.trim().length > 0;
const nonce = z.string().regex(/^[a-z0-9]{8,64}$/);

const MessageBody = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("TEXT"),
    body: z.string().max(MAX_TEXT, "That message is too long. Send it as a file instead.").refine(hasContent, "Write something first."),
    nonce,
  }),
  z.object({
    kind: z.literal("CODE"),
    body: z
      .string()
      .max(MAX_CODE, "That's too much code for one block. Send it as a file instead.")
      .refine(hasContent, "Paste some code first."),
    language: z
      .string()
      .regex(/^[a-z0-9+#-]{1,20}$/)
      .nullish(),
    nonce,
  }),
]);
const NameBody = z.object({ name: z.string().trim().min(1, "Enter a name.").max(MAX_NAME) });

const announcePeople = async (roomId: string) => publish(roomId, { type: "people", people: await peopleView(roomId) });

async function welcomePerson(socket: RoomSocket) {
  const { roomId, code, token, personId } = socket.data;
  // Checked on every request, because the room or the person can be gone since the connection opened.
  const member = () => requireMember(code, token);

  socket.on("message", (data, reply) =>
    answer(reply, async () => {
      const message = parse(MessageBody, data);
      const { room, me } = await member();
      const include = { author: { select: { name: true } }, file: true } as const;
      // A resend after a lost reply: hand back the one that was stored the first time.
      const stored = await db.message.findUnique({ where: { authorId_nonce: { authorId: me.id, nonce: message.nonce } }, include });
      if (stored) return messageView(stored);

      rateLimit(`message:${me.id}`, 20, 10_000);
      const language = message.kind === "CODE" ? (message.language ?? null) : null;
      const view = messageView(
        await db.message.create({
          data: { roomId: room.id, authorId: me.id, kind: message.kind, body: message.body, language, nonce: message.nonce },
          include,
        }),
      );
      publish(room.id, { type: "message", message: view });
      return view;
    }),
  );

  socket.on("rename", (data, reply) =>
    answer(reply, async () => {
      const { name } = parse(NameBody, data);
      const { room, me } = await member();
      rateLimit(`name:${me.id}`, 10, 60_000);
      await db.participant.update({ where: { id: me.id }, data: { name } });
      await announcePeople(room.id);
      return { name };
    }),
  );

  socket.on("renew", (_data, reply) =>
    answer(reply, async () => {
      const { room, me } = await member();
      if (!me.isOwner) throw new HttpError(403, "Only the person who created this sharing point can renew it.");
      const expiresAt = await renewRoom(room.id);
      if (!expiresAt) throw closedError();
      return { expiresAt: expiresAt.getTime() };
    }),
  );

  comeOnline(personId);
  socket.on("disconnect", () => {
    goOffline(personId);
    refreshAdmins(roomId);
    // Wait a moment: a page refresh shouldn't look like someone leaving.
    setTimeout(() => announcePeople(roomId).catch(() => {}), 2_000).unref();
  });

  // Every connection starts with the whole room, so a phone that slept is up to date again as
  // soon as it reconnects. Joining comes first, so nothing sent meanwhile is missed.
  await socket.join([roomId, `person:${personId}`]);
  try {
    const snapshot = await snapshotOf(roomId);
    if (!snapshot) {
      socket.emit("event", { type: "closed", reason: "expired" });
      return void socket.disconnect();
    }
    socket.emit("event", { type: "snapshot", snapshot });
    await announcePeople(roomId);
  } catch (error) {
    console.error("[socket]", error);
    socket.conn.close(); // The browser reconnects and tries again.
  }
}

// ---- Admins ----

async function admitAdmin(socket: AdminSocket) {
  checkOrigin(socket.request);
  const session = await sessionByToken(cookieOf(socket.request.headers, "sp_admin"));
  if (!session) throw new HttpError(401, "Sign in again.");
  socket.data = { sessionId: session.id, expiresAt: session.expiresAt.getTime(), watching: null };
}

function welcomeAdmin(socket: AdminSocket) {
  void socket.join(`session:${socket.data.sessionId}`);
  socket.on("watch", async (roomId) => {
    socket.data.watching = typeof roomId === "string" ? roomId : null;
    if (socket.data.watching) socket.emit("room", await adminRoom(socket.data.watching, connectionsIn(socket.data.watching)));
  });
  socket.on("act", (action, reply) => answer(reply, () => runAction(action)));
  void adminOverview().then((overview) => socket.emit("overview", overview));
}

function connectionsIn(roomId: string): Connection[] {
  const sockets = [...(store.__spLive?.rooms.sockets.values() ?? [])];
  return sockets
    .filter((socket) => socket.data.roomId === roomId)
    .map((socket) => ({
      id: socket.id,
      personId: socket.data.personId,
      since: socket.data.since,
      ip: socket.data.ip,
      transport: socket.conn.transport.name,
    }));
}

const stale = new Set<string>();
let refreshing: NodeJS.Timeout | undefined;

/** Bundles changes: a busy room refreshes the panel a few times a second at most. */
function refreshAdmins(roomId: string) {
  if (!store.__spLive?.admins.sockets.size) return;
  stale.add(roomId);
  refreshing ??= setTimeout(() => {
    refreshing = undefined;
    const changed = new Set(stale);
    stale.clear();
    pushToAdmins(changed).catch((error) => console.error("[panel]", error));
  }, 300);
}

async function pushToAdmins(changed: Set<string>) {
  const { admins } = store.__spLive!;
  for (const socket of admins.sockets.values()) if (socket.data.expiresAt <= Date.now()) socket.disconnect();
  admins.emit("overview", await adminOverview());
  for (const roomId of changed) {
    const watchers = [...admins.sockets.values()].filter((socket) => socket.data.watching === roomId);
    if (!watchers.length) continue;
    const room = await adminRoom(roomId, connectionsIn(roomId));
    watchers.forEach((socket) => socket.emit("room", room));
  }
}
