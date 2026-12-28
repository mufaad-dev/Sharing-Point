import { cleanPath, setupScript } from "@/lib/setup-script";
import { config } from "@/server/config";
import { route } from "@/server/http";
import { isScriptKey } from "@/server/script-key";
import { settings } from "@/server/settings";

/** The script that connects the domain, for `curl` on the server itself. The link is on the Domain page. */
export const GET = route(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  if (!isScriptKey(searchParams.get("key") ?? "")) {
    // Whoever sees this is about to run it, so the answer is a script too.
    return script("echo 'This link has expired. Copy a new one from the Domain page of the admin panel.' >&2\nexit 1\n");
  }
  const { domain, port, maxFileMb } = settings();
  const cert = cleanPath(searchParams.get("cert") ?? "");
  const key = cleanPath(searchParams.get("cert-key") ?? "");
  return script(
    setupScript({
      server: searchParams.get("server") === "apache" ? "apache" : "nginx",
      domain,
      target: "127.0.0.1",
      port: config.publicPort ?? port,
      maxFileMb,
      certificate: cert && key ? { cert, key } : undefined,
    }),
  );
});

const script = (text: string) => new Response(text, { headers: { "Content-Type": "text/x-shellscript; charset=utf-8", "Cache-Control": "no-store" } });
