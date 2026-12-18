CREATE TABLE IF NOT EXISTS "PatientDocumentUpload" (
    "userId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "offset" INTEGER NOT NULL,
    "totalBytes" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PatientDocumentUpload_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "PatientDocumentUpload_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "PatientDocumentUpload_expiresAt_idx" ON "PatientDocumentUpload"("expiresAt");
CREATE INDEX IF NOT EXISTS "PatientDocument_userId_createdAt_idx" ON "PatientDocument"("userId", "createdAt");
