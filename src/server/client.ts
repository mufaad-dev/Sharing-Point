import "server-only";
import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

export interface Client {
  ip: string;
  https: boolean;
  /** Came through nginx or Apache rather than straight to the port. */
  proxied: boolean;
}

const plain = (address: string) => address.replace(/^::ffff:/, "");

/** Loopback and private networks: where a reverse proxy lives. */
export function isPrivate(ip: string) {
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd]|fe80:)/i.test(ip);
}

/** Who is asking. Forwarded headers only count when they come from a proxy on this server or network. */
export function clientOf(req: IncomingMessage): Client {
  const peer = plain(req.socket.remoteAddress ?? "");
  const first = (name: string) => String(req.headers[name] ?? "");
  if (!isPrivate(peer)) return { ip: peer, https: false, proxied: false };
  const forwarded = plain(first("x-forwarded-for").split(",").pop()!.trim());
  return {
    ip: isIP(forwarded) ? forwarded : peer,
    https: first("x-forwarded-proto").split(",")[0].trim() === "https",
    proxied: isIP(forwarded) > 0,
  };
}

/** Reads one cookie from a raw request, or "" if it isn't there. */
export function cookieOf({ cookie = "" }: { cookie?: string }, name: string) {
  for (const part of cookie.split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(at + 1).trim());
    } catch {
      return ""; // Not something this app wrote.
    }
  }
  return "";
}

/** The gate stores its findings in these headers for route handlers. It overwrites anything sent from outside. */
export const IP_HEADER = "x-sp-ip";
export const HTTPS_HEADER = "x-sp-https";
export const PORT_HEADER = "x-sp-port";

export const ipOf = (request: Request) => request.headers.get(IP_HEADER) ?? "";
export const isHttps = (request: Request) => request.headers.get(HTTPS_HEADER) === "1";

/** "Chrome on Windows", good enough to tell two people apart. */
export function deviceName(userAgent: string) {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Firefox\/|FxiOS/.test(userAgent)
        ? "Firefox"
        : /Chrome\/|CriOS/.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "";
  const system = /iPhone/.test(userAgent)
    ? "iPhone"
    : /iPad/.test(userAgent)
      ? "iPad"
      : /Android/.test(userAgent)
        ? "Android"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Mac OS X/.test(userAgent)
            ? "Mac"
            : /Linux/.test(userAgent)
              ? "Linux"
              : "";
  return browser && system ? `${browser} on ${system}` : browser || system || "Unknown device";
}
