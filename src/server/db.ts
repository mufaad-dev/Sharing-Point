import "server-only";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { config } from "./config";

// Next loads modules more than once; keep one connection for the whole process.
const store = globalThis as unknown as { __spDb?: PrismaClient };

/** Connects on first use, so `next build` can import this without a database. */
export const db = new Proxy({} as PrismaClient, {
  get(_target, key) {
    const client = (store.__spDb ??= new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${config.databaseFile}` }) }));
    const value = Reflect.get(client, key, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

/** These two belong to the connection, so they're set each time the app starts. */
export async function prepareConnection() {
  await db.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await db.$queryRawUnsafe("PRAGMA secure_delete = ON");
}

/** Flushes the write-ahead log so deleted chats don't linger there either. */
export async function flushDeleted() {
  await db.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE)");
}
