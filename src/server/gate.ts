import "server-only";
import { createHmac } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { themeVars } from "@/lib/theme";
import { clientOf, HTTPS_HEADER, IP_HEADER, PORT_HEADER } from "./client";
import { noteVisit } from "./domain";
import { isMainSite } from "./host";
import { hub } from "./hub";
import { isInstalled, settings } from "./settings";
import { lockedError, mayEnter } from "./site-lock";

/**
 * Every request passes here before Next or Socket.IO sees it. The rules:
 *  - before the setup is finished, only the setup works, on any address;
 *  - after that, the site itself only answers on its domain;
 *  - if an admin locked it with a password, it only answers people who entered that. The password
 *    page and what a phone fetches to install the site stay open, because that comes without cookies;
 *  - the admin panel also answers on ip:port, so it can be reached before the domain works.
 */
export type Verdict = "pass" | "answered";

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** What the admin panel needs when it's opened by ip:port. Everything else is refused there. */
function isAdminTraffic(path: string) {
  return (
    under(path, `/${settings().adminPath}`) ||
    under(path, "/api/admin") ||
    under(path, "/api/cron") ||
    under(path, "/brand") ||
    under(path, "/socket.io") ||
    under(path, "/_next") ||
    (process.env.NODE_ENV === "development" && path.startsWith("/__next"))
  );
}

const OPEN_WHEN_LOCKED = ["/unlock", "/api/unlock", "/app.webmanifest", "/sw.js"];

export function gate(req: IncomingMessage, res: ServerResponse): Verdict {
  const raw = (req.url ?? "/").split("?")[0];
  // Dots and backslashes that a later step might resolve to a different path than the one checked here.
  if (/(^|\/)(\.|%2e){1,2}(\/|$)|\\|%5c|%2f/i.test(raw) || !raw.startsWith("/")) return send(res, 400, { error: "Bad address." });

  const client = clientOf(req);
  req.headers[IP_HEADER] = client.ip;
  req.headers[HTTPS_HEADER] = client.https ? "1" : "0";
  req.headers[PORT_HEADER] = String(req.socket.localPort ?? "");

  if (raw === "/api/health") return send(res, 200, { ok: true, version: hub()!.version });
  if (raw === "/api/ping") {
    const nonce = new URL(req.url!, "http://x").searchParams.get("nonce") ?? "";
    return send(res, 200, { answer: pingAnswer(nonce.slice(0, 100)) });
  }

  const wantsPage = req.method === "GET" && !under(raw, "/api") && !under(raw, "/socket.io");

  if (!isInstalled()) {
    if (["/setup", "/api/setup", "/brand", "/_next"].some((prefix) => under(raw, prefix)) || raw.startsWith("/__next")) return "pass";
    if (!wantsPage) return send(res, 503, { error: "Finish the setup first." });
    res.writeHead(307, { Location: "/setup", "Cache-Control": "no-store" }).end();
    return "answered";
  }

  if (isMainSite(req.headers.host)) {
    if (client.proxied) noteVisit(client.https);
    // The live chat checks the password itself, because it shares its address with the admin panel.
    if (mayEnter(req.headers) || isAdminTraffic(raw) || OPEN_WHEN_LOCKED.includes(raw)) return "pass";
    if (!wantsPage) return send(res, 423, { error: lockedError().message });
    res.writeHead(307, { Location: `/unlock?to=${encodeURIComponent(raw)}`, "Cache-Control": "no-store" }).end();
    return "answered";
  }
  if (isAdminTraffic(raw)) return "pass";
  return wantsPage ? blockedPage(res) : send(res, 403, { error: "This only works on the site's own domain." });
}

// "ping:" keeps this apart from everything else that's signed with the same secret. Anyone can ask for a ping.
export const pingAnswer = (nonce: string) => createHmac("sha256", settings().instanceSecret).update(`ping:${nonce}`).digest("hex");

function send(res: ServerResponse, status: number, body: object): Verdict {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
  return "answered";
}

/** Says nothing about which site lives here, because whoever sees this found the server by its IP address. */
function blockedPage(res: ServerResponse): Verdict {
  const { accentColor, baseColor } = settings();
  const theme = themeVars(accentColor, baseColor).dark;
  res
    .writeHead(403, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    })
    .end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not available here</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:${theme.ground};color:${theme.text};font:1.125rem/1.6 ui-sans-serif,system-ui,sans-serif}
main{max-width:30rem;padding:2rem}h1{font-size:1.75rem;line-height:1.2;margin:0 0 .75rem}p{margin:0;color:${theme.muted}}
i{display:block;width:3.5rem;height:.5rem;border-radius:2px;background:${theme.tick};margin-bottom:1.75rem}</style>
<main><i></i><h1>This site only opens on its own domain</h1><p>Use the website's name instead of a server address and port.</p></main></html>`);
  return "answered";
}
