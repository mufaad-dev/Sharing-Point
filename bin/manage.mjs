// Gets you back in when the admin panel can't. In Docker:
//   docker compose exec app node bin/manage.mjs show
//   docker compose run --rm app node bin/manage.mjs set-port 4442     (when the app won't start)
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import Database from "better-sqlite3";
import { hashPassword } from "./password.mjs";

const HELP = `Usage: node bin/manage.mjs <command>

  show                         Print the domain, port, admin address and admin email
  reset-password [password]    Set a new admin password (makes one up if you leave it out)
  set-port <number>            Change the port
  set-admin-path <name>        Change the admin address, for example: set-admin-path admin
`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [command, value] = process.argv.slice(2);
if (!command || command === "help" || command === "--help") {
  console.log(HELP);
  process.exit(0);
}

const file = path.resolve((process.env.DATABASE_URL ?? "file:./data/sharing-point.db").replace(/^file:/, ""));
if (!existsSync(file)) fail(`There is no database at ${file}. Start the app once first.`);
const db = new Database(file);
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");
const settings = db.prepare('SELECT * FROM "Settings" WHERE id = 1').get();
if (!settings) fail("The app has not been started yet, so there is nothing to change.");
const RESTART = "Now restart the app: docker compose restart";

switch (command) {
  case "show": {
    const admin = db.prepare('SELECT email FROM "Admin" LIMIT 1').get();
    console.log(`Installed:   ${settings.installedAt ? "yes" : "no, open the app in a browser to run the setup"}`);
    console.log(`Domain:      ${settings.domain || "-"}`);
    console.log(`Port:        ${settings.port}${settings.previousPort ? ` (and ${settings.previousPort} until it is closed)` : ""}`);
    console.log(`Admin page:  /${settings.adminPath}`);
    console.log(`Site lock:   ${settings.siteLocked ? "on, visitors need the site password" : "off"}`);
    console.log(`Admin email: ${admin?.email ?? "-"}`);
    break;
  }
  case "reset-password": {
    const admin = db.prepare('SELECT id, email FROM "Admin" LIMIT 1').get();
    if (!admin) fail("There is no admin yet. Open the app in a browser to run the setup.");
    const password = value ?? randomBytes(12).toString("base64url");
    if (password.length < 10) fail("Use at least 10 characters.");
    db.prepare('UPDATE "Admin" SET passwordHash = ? WHERE id = ?').run(await hashPassword(password), admin.id);
    db.prepare('DELETE FROM "AdminSession" WHERE adminId = ?').run(admin.id);
    console.log(`The password for ${admin.email} is now: ${password}\nEveryone who was signed in has been signed out.`);
    break;
  }
  case "set-port": {
    const port = Number(value);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) fail("Give a port between 1024 and 65535.");
    db.prepare('UPDATE "Settings" SET port = ?, previousPort = NULL WHERE id = 1').run(port);
    console.log(`The port is now ${port}. ${RESTART}`);
    break;
  }
  case "set-admin-path": {
    const name = (value ?? "").replace(/^\/+|\/+$/g, "").toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(name) || ["api", "brand", "s", "setup", "unlock"].includes(name)) {
      fail("Use 2 to 40 letters, numbers, dashes or underscores. api, brand, setup and unlock are taken.");
    }
    db.prepare('UPDATE "Settings" SET adminPath = ? WHERE id = 1').run(name);
    console.log(`The admin page is now /${name}. ${RESTART}`);
    break;
  }
  default:
    fail(HELP);
}
db.close();
