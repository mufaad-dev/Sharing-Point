import { cleanRooms } from "@/server/cleanup";
import { cronRoute } from "@/server/cron";

export const dynamic = "force-dynamic";

const run = cronRoute(cleanRooms);
export { run as GET, run as POST };
