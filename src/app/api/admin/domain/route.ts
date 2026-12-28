import { requireAdmin } from "@/server/admin-auth";
import { domainStatus } from "@/server/domain";
import { route } from "@/server/http";

/** Does the domain reach this app yet? `?fresh=1` checks now instead of using a recent answer. */
export const GET = route(async (request: Request) => {
  await requireAdmin(request);
  const fresh = new URL(request.url).searchParams.has("fresh");
  return Response.json(await domainStatus(fresh ? 2_000 : 60_000), { headers: { "Cache-Control": "no-store" } });
});
