import "server-only";
import { networkInterfaces } from "node:os";
import { isIPv4 } from "node:net";
import { startSweeper } from "./cleanup";
import { config } from "./config";
import { db, prepareConnection } from "./db";
import { gate } from "./gate";
import { hub } from "./hub";
import { migrate } from "./migrate";
import { socketRequest, socketUpgrade, startRealtime, stopRealtime } from "./realtime";
import { isInstalled, loadSettings, settings } from "./settings";

/** Runs once, before the first request. */
export async function start() {
  const server = hub();
  if (!server) {
    throw new Error("Start the app with `npm run dev` or `npm start`. `next start` leaves out Socket.IO and the access rules.");
  }
  migrate();
  await prepareConnection();
  await loadSettings();
  startRealtime();
  await startSweeper();

  server.app = {
    request(req, res) {
      if (gate(req, res) === "answered") return true;
      if (!req.url!.startsWith("/socket.io/")) return false;
      socketRequest(req, res);
      return true;
    },
    upgrade(req, socket, head) {
      if (!req.url?.startsWith("/socket.io/")) return false;
      // Who may connect is decided per channel in realtime.ts, where the browser can be told why.
      if (isInstalled()) socketUpgrade(req, socket, head);
      else socket.destroy();
      return true;
    },
    wantedPorts: () => [settings().port, settings().previousPort],
    announce,
    async stop() {
      stopRealtime();
      await db.$disconnect();
    },
  };
}

function announce() {
  const { port, adminPath, domain } = settings();
  const shown = config.publicPort ?? port;
  // Inside a Docker network these are the container's own addresses, which nobody outside can use.
  const addresses = config.portIsFixed
    ? []
    : Object.values(networkInterfaces())
        .flatMap((list) => list ?? [])
        .filter((a) => !a.internal && isIPv4(a.address) && !/^172\.(1[7-9]|2\d|3[01])\.0\.1$/.test(a.address))
        .map((a) => a.address);
  const urls = ["localhost", ...addresses].map((host) => `  http://${host}:${shown}${isInstalled() ? `/${adminPath}` : ""}`);
  console.log(
    isInstalled()
      ? `\n${settings().siteName} is running for ${domain}. Admin panel:\n${urls.join("\n")}\n`
      : `\nReady to set up. Open one of these in a browser:\n${urls.join("\n")}\n`,
  );
}
