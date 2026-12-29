export type MessageKind = "TEXT" | "CODE" | "FILE" | "VOICE";
export type FileStatus = "AVAILABLE" | "DOWNLOADED" | "EXPIRED";

export interface PersonView {
  id: string;
  name: string;
  isOwner: boolean;
  online: boolean;
}

export interface FileView {
  id: string;
  name: string;
  mime: string;
  size: number;
  status: FileStatus;
  expiresAt: number;
  /** Who has it, first one first. The sender isn't one of them. */
  receivedBy: { id: string; name: string }[];
}

export interface VoiceView {
  id: string;
  /** How long it plays, in milliseconds. */
  ms: number;
  /** How loud it is from start to end, one hex digit per tick. */
  levels: string;
  expiresAt: number;
  /** Why it left the server, or null while it can be played. */
  gone: "expired" | "deleted" | null;
}

export interface MessageView {
  id: string;
  kind: MessageKind;
  body: string;
  language: string | null;
  createdAt: number;
  authorId: string;
  authorName: string;
  file: FileView | null;
  voice: VoiceView | null;
}

export interface Snapshot {
  now: number;
  expiresAt: number;
  people: PersonView[];
  messages: MessageView[];
}

/** Everything the server sends to people in a room over Socket.IO. */
export type RoomEvent =
  | { type: "snapshot"; snapshot: Snapshot }
  | { type: "message"; message: MessageView }
  | { type: "file"; file: FileView }
  | { type: "voice"; voice: VoiceView }
  | { type: "people"; people: PersonView[] }
  | { type: "renewed"; expiresAt: number; now: number }
  | { type: "closed"; reason: "expired" | "admin" }
  | { type: "removed" }
  /** The site got a password that this person hasn't entered yet. */
  | { type: "locked" };

/** The room socket: events from the server, and requests to it that are answered with an Ack. */
export type Ack<T> = { ok: true; data: T } | { ok: false; status: number; error: string };
export type Reply<T> = (answer: Ack<T>) => void;

export interface RoomToClient {
  event: (event: RoomEvent) => void;
}
export interface RoomToServer {
  message: (data: { kind: "TEXT" | "CODE"; body: string; language?: string | null; nonce: string }, reply: Reply<MessageView>) => void;
  rename: (data: { name: string }, reply: Reply<{ name: string }>) => void;
  renew: (data: null, reply: Reply<{ expiresAt: number }>) => void;
}

export interface Limits {
  roomMinutes: number;
  fileMinutes: number;
  voiceMinutes: number;
  maxFileBytes: number;
}

/** How the site looks and what it calls itself. */
export interface Brand {
  siteName: string;
  logoUrl: string | null;
  showName: boolean;
  /** Tell visitors that the admin can see their room. */
  adminNotice: boolean;
}

// ---- Admin panel ----

export interface RoomRow {
  id: string;
  code: string;
  createdAt: number;
  expiresAt: number;
  people: number;
  online: number;
  messages: number;
  files: number;
  bytesHeld: number;
}

export interface AdminOverview {
  now: number;
  rooms: RoomRow[];
}

export interface AdminPerson extends PersonView {
  ip: string;
  device: string;
  joinedAt: number;
  removed: boolean;
  /** One per open tab. */
  connections: { id: string; since: number; transport: string; ip: string }[];
}

export interface AdminRoom {
  now: number;
  id: string;
  code: string;
  createdAt: number;
  expiresAt: number;
  people: AdminPerson[];
  messages: MessageView[];
}

export type AdminAction =
  | { do: "close-room"; roomId: string }
  | { do: "renew-room"; roomId: string }
  | { do: "remove-person"; roomId: string; personId: string }
  | { do: "delete-file"; roomId: string; fileId: string }
  | { do: "delete-voice"; roomId: string; voiceId: string };

export interface AdminToClient {
  overview: (overview: AdminOverview) => void;
  room: (room: AdminRoom | null) => void;
}
export interface AdminToServer {
  /** Follow one room live, or none. */
  watch: (roomId: string | null) => void;
  act: (action: AdminAction, reply: Reply<null>) => void;
}

export interface DomainStatus {
  domain: string;
  checkedAt: number;
  /** Where the domain points, from DNS. */
  addresses: string[];
  state: "local" | "ready" | "no-dns" | "no-answer" | "elsewhere";
  /** Visitors get the site over HTTPS, without a warning from the browser. */
  https: boolean;
  /** What answers on https://. Null when nothing does. */
  certificate: Certificate | null;
  /** http:// sends visitors on to https://. */
  redirects: boolean;
  /** This server can't open its own public address. A visitor who came through it is the only proof that it works. */
  onlyVisitors: boolean;
}

export interface Certificate {
  problem: "expired" | "not-yet" | "wrong-name" | "self-signed" | "untrusted" | null;
  issuer: string;
  /** The domains it's for. */
  names: string[];
  until: number;
  daysLeft: number;
  /** It should have been renewed by now. */
  endsSoon: boolean;
}

/** The settings an admin can see. Secrets are reduced to whether they're set. */
export interface AdminSettings {
  domain: string;
  siteName: string;
  shortDescription: string;
  description: string;
  logoUrl: string | null;
  showName: boolean;
  accentColor: string;
  baseColor: string;
  defaultTheme: "dark" | "light";
  adminPath: string;
  port: number;
  previousPort: number | null;
  portIsFixed: boolean;
  roomMinutes: number;
  fileMinutes: number;
  voiceMinutes: number;
  maxFileMb: number;
  maxRoomMb: number;
  adminNotice: boolean;
  /** Visitors need a password for the whole site. */
  siteLocked: boolean;
  hasSitePassword: boolean;
  recaptchaSiteKey: string;
  hasRecaptchaSecret: boolean;
  usesTestCaptcha: boolean;
  /** Google refused the secret key, so nobody can open a room. */
  captchaRefused: boolean;
  cronSecret: string;
  /** Opens the link that hands the setup script to the server. */
  scriptKey: string;
}

export const MAX_TEXT = 20_000;
export const MAX_CODE = 200_000;
export const MAX_NAME = 40;
export const MAX_VOICE_MS = 3 * 60_000;
/** Room for 3 minutes in the best quality a browser might pick by itself. The recorder asks for about 1.4 MB. */
export const MAX_VOICE_BYTES = 6 * 1024 * 1024;
