import { siteColors } from "@/server/app-icon";
import { settings } from "@/server/settings";

export const dynamic = "force-dynamic";

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The service worker. All it does is show a page of our own when the installed app is opened
 * without a connection, or while the server is being updated and only the web server in front of it
 * answers. It stores nothing: rooms are meant to disappear, so no part of one may stay behind in a
 * cache. That also means that opening the app always gets the newest version.
 */
export function GET() {
  const { ground, text, muted, action, "on-action": onAction } = siteColors();
  const page = (title: string, about: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="${ground}"><title>${escape(settings().siteName)}</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:${ground};color:${text};font:1.125rem/1.6 ui-sans-serif,system-ui,sans-serif}
main{max-width:26rem;padding:2rem}h1{font-size:1.75rem;line-height:1.2;margin:0 0 .75rem}p{margin:0 0 1.75rem;color:${muted}}
button{font:inherit;font-weight:600;min-height:3rem;padding:0 1.5rem;border:0;border-radius:.5rem;background:${action};color:${onAction}}</style>
<main><h1>${title}</h1><p>${about}</p><button onclick="location.reload()">Try again</button></main>
<script>const look=()=>fetch("/api/health",{cache:"no-store"}).then((r)=>r.ok&&location.reload(),()=>{});addEventListener("online",look);setInterval(look,5000)</script></html>`;

  const pages = {
    offline: page("You're offline", "This opens by itself as soon as you have a connection again."),
    waiting: page("One moment", `${escape(settings().siteName)} isn't answering right now. If it's being updated, that takes a few seconds. This opens by itself.`),
  };

  const script = `const pages = ${JSON.stringify(pages).replace(/</g, "\\u003c")};
const show = (page) => new Response(page, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).then(
      (response) => (response.status > 501 ? show(pages.waiting) : response),
      () => show(pages.offline),
    ),
  );
});
`;
  return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
}
