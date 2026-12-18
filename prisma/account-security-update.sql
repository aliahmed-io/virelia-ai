ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "sessionVersion" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS "AccountEvent" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "AccountEvent_subjectId_createdAt_idx" ON "AccountEvent"("subjectId", "createdAt");
CREATE TABLE IF NOT EXISTS "LoginAttempt" (
  "key" TEXT PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "LoginAttempt_expiresAt_idx" ON "LoginAttempt"("expiresAt");
CREATE TABLE IF NOT EXISTS "PasswordRecovery" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "codeHash" TEXT NOT NULL UNIQUE,
  "sessionVersion" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "PasswordRecovery_expiresAt_idx" ON "PasswordRecovery"("expiresAt");
