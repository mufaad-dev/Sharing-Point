import { siteColors } from "@/server/app-icon";
import { settings } from "@/server/settings";

export const dynamic = "force-dynamic";

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The service worker. All it does is show a page of our own when the installed app is opened
 * without a connection. It stores nothing: rooms are meant to disappear, so no part of one may
 * stay behind in a cache.
 */
export function GET() {
  const { ground, text, muted, action, "on-action": onAction } = siteColors();
  const offline = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="${ground}"><title>${escape(settings().siteName)}</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:${ground};color:${text};font:1.125rem/1.6 ui-sans-serif,system-ui,sans-serif}
main{max-width:26rem;padding:2rem}h1{font-size:1.75rem;line-height:1.2;margin:0 0 .75rem}p{margin:0 0 1.75rem;color:${muted}}
button{font:inherit;font-weight:600;min-height:3rem;padding:0 1.5rem;border:0;border-radius:.5rem;background:${action};color:${onAction}}</style>
<main><h1>You're offline</h1><p>This opens by itself as soon as you have a connection again.</p><button onclick="location.reload()">Try again</button></main>
<script>const look=()=>fetch("/api/health",{cache:"no-store"}).then(()=>location.reload(),()=>{});addEventListener("online",look);setInterval(look,5000)</script></html>`;

  const script = `const offline = ${JSON.stringify(offline).replace(/</g, "\\u003c")};
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => new Response(offline, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })),
  );
});
`;
  return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
}
