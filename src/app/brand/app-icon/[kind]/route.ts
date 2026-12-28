import { appIcon, ICONS, type IconKind } from "@/server/app-icon";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!Object.hasOwn(ICONS, kind)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await appIcon(kind as IconKind)), {
    // The address changes with the picture, so it can be kept.
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
