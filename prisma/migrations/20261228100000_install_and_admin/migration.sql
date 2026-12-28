-- AlterTable
ALTER TABLE "Message" ADD COLUMN "nonce" TEXT;

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "installedAt" DATETIME,
    "domain" TEXT NOT NULL DEFAULT '',
    "siteName" TEXT NOT NULL DEFAULT 'Sharing Point',
    "shortDescription" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "logoFile" TEXT,
    "showName" BOOLEAN NOT NULL DEFAULT true,
    "accentColor" TEXT NOT NULL DEFAULT '#ffc845',
    "baseColor" TEXT NOT NULL DEFAULT '#0e2b30',
    "defaultTheme" TEXT NOT NULL DEFAULT 'dark',
    "adminPath" TEXT NOT NULL DEFAULT 'admin',
    "port" INTEGER NOT NULL,
    "previousPort" INTEGER,
    "roomMinutes" INTEGER NOT NULL DEFAULT 30,
    "fileMinutes" INTEGER NOT NULL DEFAULT 5,
    "maxFileMb" INTEGER NOT NULL DEFAULT 100,
    "maxRoomMb" INTEGER NOT NULL DEFAULT 500,
    "adminNotice" BOOLEAN NOT NULL DEFAULT true,
    "recaptchaSiteKey" TEXT NOT NULL DEFAULT '',
    "recaptchaSecretKey" TEXT NOT NULL DEFAULT '',
    "cronSecret" TEXT NOT NULL,
    "instanceSecret" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "AdminSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "AdminSession_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Participant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roomId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "tokenHash" TEXT NOT NULL,
    "joinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "removedAt" DATETIME,
    CONSTRAINT "Participant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Participant" ("id", "isOwner", "joinedAt", "name", "roomId", "tokenHash") SELECT "id", "isOwner", "joinedAt", "name", "roomId", "tokenHash" FROM "Participant";
DROP TABLE "Participant";
ALTER TABLE "new_Participant" RENAME TO "Participant";
CREATE UNIQUE INDEX "Participant_tokenHash_key" ON "Participant"("tokenHash");
CREATE INDEX "Participant_roomId_idx" ON "Participant"("roomId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");

-- CreateIndex
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Message_authorId_nonce_key" ON "Message"("authorId", "nonce");

