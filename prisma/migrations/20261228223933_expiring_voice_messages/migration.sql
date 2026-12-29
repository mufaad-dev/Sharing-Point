-- AlterTable
ALTER TABLE "Settings" ADD COLUMN "voiceMinutes" INTEGER NOT NULL DEFAULT 10;

-- AlterTable: the Download table already says who has a file.
ALTER TABLE "SharedFile" DROP COLUMN "takenBy";

-- RedefineTables: voice messages that are already there get their 10 minutes from when they were sent.
CREATE TABLE "new_Voice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roomId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "levels" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "removedAt" DATETIME,
    CONSTRAINT "Voice_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Voice_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Voice" ("id", "roomId", "messageId", "mime", "size", "durationMs", "levels", "storageKey", "createdAt", "expiresAt", "removedAt")
SELECT "id", "roomId", "messageId", "mime", "size", "durationMs", "levels", "storageKey", "createdAt", strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt", '+10 minutes'), "removedAt" FROM "Voice";
DROP TABLE "Voice";
ALTER TABLE "new_Voice" RENAME TO "Voice";
CREATE UNIQUE INDEX "Voice_messageId_key" ON "Voice"("messageId");
CREATE UNIQUE INDEX "Voice_storageKey_key" ON "Voice"("storageKey");
CREATE INDEX "Voice_roomId_idx" ON "Voice"("roomId");
CREATE INDEX "Voice_removedAt_expiresAt_idx" ON "Voice"("removedAt", "expiresAt");
