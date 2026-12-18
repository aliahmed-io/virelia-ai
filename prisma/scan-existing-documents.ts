import { PrismaClient } from "@prisma/client";
import { directDatabaseUrl } from "../src/lib/database-url";
import { scanDocument, scannerConfigured } from "../src/lib/document-scanner";
import { DOCUMENT_MAX_BYTES, matchesDocumentFormat } from "../src/lib/document-files";

async function main() {
  const datasourceUrl = directDatabaseUrl();
  if (!datasourceUrl || !scannerConfigured()) throw new Error("Configure the database and scanner.");
  const db = new PrismaClient({ datasourceUrl });
  const totals = { clean: 0, quarantined: 0, changed: 0 };
  try {
    let cursor = "";
    while (true) {
      const record = await db.patientDocument.findFirst({
        where: { id: { gt: cursor }, scannedAt: null },
        orderBy: { id: "asc" },
        select: { id: true, updatedAt: true, fileUrl: true, fileSize: true, fileName: true },
      });
      if (!record) break;
      cursor = record.id;
      const payload = /^data:[^,;]+;base64,([A-Za-z0-9+/=]+)$/.exec(record.fileUrl)?.[1];
      const bytes = payload && payload.length <= Math.ceil(DOCUMENT_MAX_BYTES / 3) * 4
        ? Buffer.from(payload, "base64") : null;
      if (!bytes?.length || bytes.length !== record.fileSize || bytes.length > DOCUMENT_MAX_BYTES ||
        !matchesDocumentFormat(record.fileName, bytes)) {
        totals.quarantined++;
        continue;
      }
      const scan = await scanDocument(bytes);
      if (scan === "unavailable") throw new Error("Scanner unavailable. Retry to resume.");
      if (scan === "infected") {
        totals.quarantined++;
        continue;
      }
      const update = await db.patientDocument.updateMany({
        where: { id: record.id, updatedAt: record.updatedAt, scannedAt: null },
        data: { scannedAt: new Date() },
      });
      if (update.count) totals.clean++;
      else totals.changed++;
    }
  } finally {
    console.log(totals);
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error("Document review stopped. Verify the database and scanner configuration and retry.");
  process.exitCode = 1;
});
