import "server-only";
import { isIP } from "node:net";
import { settings } from "./settings";

/** Names that only work on this computer, for trying the app out before there is a domain. */
export const isLocalDomain = (domain: string) => domain === "localhost" || domain.endsWith(".localhost");

export function splitHost(host: string): [name: string, port: string] {
  const match = /^(\[[^\]]+\]|[^:]*)(?::(\d+))?$/.exec(host.trim().toLowerCase());
  return match ? [match[1].replace(/\.$/, ""), match[2] ?? ""] : ["", ""];
}

/**
 * Is this the address visitors are meant to use? The domain with the app's own port behind it
 * doesn't count: that skips the proxy, and with it HTTPS.
 */
export function isMainSite(host: string | undefined) {
  const { domain } = settings();
  const [name, port] = splitHost(host ?? "");
  if (!domain || name !== domain) return false;
  return isLocalDomain(domain) || port === "" || port === "80" || port === "443";
}

/** Accepts "https://Example.com/" and returns "example.com". Null if it can't be a domain. */
export function cleanDomain(input: string): string | null {
  const typed = input.trim().replace(/^https?:\/\//i, "").split(/[/?#]/)[0];
  let name: string;
  try {
    name = new URL(`http://${typed}`).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  if (isLocalDomain(name)) return name;
  if (isIP(name) || name.startsWith("[") || name.length > 253) return null;
  const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  return new RegExp(`^(?:${label}\\.)+${label}$`).test(name) ? name : null;
}
