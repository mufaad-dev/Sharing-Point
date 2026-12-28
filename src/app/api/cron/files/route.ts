import { cleanFiles } from "@/server/cleanup";
import { cronRoute } from "@/server/cron";

export const dynamic = "force-dynamic";

const run = cronRoute(cleanFiles);
export { run as GET, run as POST };
