import { readLogo } from "@/server/logo";

export const dynamic = "force-dynamic";

export async function GET() {
  const logo = await readLogo();
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.type,
      // The address changes with the file, so browsers can keep it.
      "Cache-Control": "public, max-age=31536000, immutable",
      // An SVG can carry scripts. Opened by itself, it isn't allowed to run them.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    },
  });
}
