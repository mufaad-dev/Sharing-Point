import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "./config";

/**
 * Brings the database up to date at startup, so installing and updating need no extra command.
 * It keeps the same records as `prisma migrate deploy`, and the two can be mixed freely.
 */
export function migrate() {
  mkdirSync(path.dirname(config.databaseFile), { recursive: true });
  const folder = path.join(/*turbopackIgnore: true*/ process.cwd(), "prisma", "migrations");
  const db = new Database(config.databaseFile);
  try {
    db.pragma("journal_mode = WAL");
    // Overwrite deleted rows with zeros, so an expired chat can't be read back out of the file.
    db.pragma("secure_delete = ON");
    // Rebuilding a table drops the old one. With foreign keys on, that would delete everything pointing at it.
    db.pragma("foreign_keys = OFF");
    db.exec(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL, "checksum" TEXT NOT NULL, "finished_at" DATETIME, "migration_name" TEXT NOT NULL,
      "logs" TEXT, "rolled_back_at" DATETIME, "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0)`);
    const done = new Set(
      db.prepare('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL').pluck().all() as string[],
    );
    const names = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !done.has(entry.name))
      .map((entry) => entry.name)
      .sort();
    for (const name of names) {
      const sql = readFileSync(path.join(folder, name, "migration.sql"), "utf8");
      db.transaction(() => {
        db.exec(sql);
        if ((db.pragma("foreign_key_check") as unknown[]).length) throw new Error(`Migration ${name} left broken links in the database.`);
        db.prepare(
          'INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count) VALUES (?, ?, ?, ?, ?, 1)',
        ).run(randomUUID(), createHash("sha256").update(sql).digest("hex"), name, Date.now(), Date.now());
      })();
      console.log(`Database updated: ${name}`);
    }
  } finally {
    db.close();
  }
}
