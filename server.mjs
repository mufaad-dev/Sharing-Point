// Starts the app. It owns the ports, so an admin can move the app to another one without a
// restart. Everything else (who may see what, Socket.IO, pages) lives in src/.
import { EventEmitter } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dev = process.argv.includes("--dev");
process.env.NODE_ENV = dev ? "development" : "production";

/** Port -> { server, sockets }. More than one is open while a port change is being finished. */
const open = new Map();
let nextHandler;
// Next hangs its hot-reload socket on this. In production nothing uses it.
const nextUpgrades = new EventEmitter();

const hub = (globalThis.__spHub = {
  /** Set by src/server/start.ts once the database and settings are ready. */
  app: null,

  /** Different after every build. Pages compare it with their own to find out that they're outdated. */
  version: "",

  ports: () => [...open.keys()],

  listen(port) {
    if (open.has(port)) return Promise.resolve();
    const server = createServer((req, res) => {
      if (!hub.app.request(req, res)) nextHandler(req, res);
    });
    server.requestTimeout = 60 * 60_000; // a big upload on a slow line may take a while
    server.on("upgrade", (req, socket, head) => {
      if (hub.app.upgrade(req, socket, head)) return;
      if (dev) nextUpgrades.emit("upgrade", req, socket, head);
      else socket.destroy();
    });
    const sockets = new Set();
    server.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, () => {
        server.off("error", reject);
        open.set(port, { server, sockets });
        rememberPort(port);
        resolve();
      });
    });
  },

  /** Stops accepting on a port, then gives requests in progress a few seconds to finish. */
  close(port, graceMs = 5_000) {
    const entry = open.get(port);
    if (!entry) return;
    open.delete(port);
    entry.server.close();
    entry.server.closeIdleConnections();
    setTimeout(() => entry.sockets.forEach((socket) => socket.destroy()), graceMs).unref();
    rememberPort([...open.keys()].at(-1));
  },
});

/** The Docker health check reads this, because the port can change while the app runs. */
function rememberPort(port) {
  try {
    if (port) writeFileSync(join(tmpdir(), "sharing-point.port"), String(port));
  } catch {
    // Only the health check needs it.
  }
}

const { default: next } = await import("next");
const app = next({ dev, httpServer: nextUpgrades });
nextHandler = app.getRequestHandler();
await app.prepare();
if (!dev) hub.version = readFileSync(new URL(".next/BUILD_ID", import.meta.url), "utf8").trim();
await startApp();

/**
 * src/instrumentation.ts fills in hub.app, but Next only runs it when the first request comes in.
 * So make that request here, on a private port, before anyone else can get in.
 */
async function startApp() {
  if (hub.app) return;
  const server = createServer((req, res) => nextHandler(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  await fetch(`http://127.0.0.1:${server.address().port}/brand/icon`).catch(() => {});
  server.close();
  server.closeAllConnections();
}

if (!hub.app) {
  console.error("The app did not start. See the error above.");
  process.exit(1);
}

const [main, previous] = hub.app.wantedPorts();
try {
  await hub.listen(main);
} catch (error) {
  console.error(
    error.code === "EADDRINUSE"
      ? `Port ${main} is already used by another program. Stop that program, or move this app with: node bin/manage.mjs set-port <number>`
      : error,
  );
  process.exit(1);
}
if (previous) await hub.listen(previous).catch((error) => console.warn(`The previous port ${previous} could not be reopened: ${error.message}`));
hub.app.announce();

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  for (const port of hub.ports()) hub.close(port, 1_500);
  await hub.app.stop().catch(() => {});
  setTimeout(() => process.exit(0), 1_600);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
