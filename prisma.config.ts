import "dotenv/config";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig } from "prisma/config";

// Resolve from the project root, the same way the app does, so both always use the same file.
const file = resolve((process.env.DATABASE_URL ?? "file:./data/sharing-point.db").replace(/^file:/, ""));

// SQLite creates the file but not the folder it lives in.
mkdirSync(dirname(file), { recursive: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: `file:${file}` },
});
