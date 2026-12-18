import { PrismaClient } from "@prisma/client";
import { directDatabaseUrl } from "../src/lib/database-url";

async function main() {
  const url = directDatabaseUrl();
  if (!url) throw new Error("Configure the target database before pruning expired data.");
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    const now = new Date();
    const [uploads, attempts, grants] = await db.$transaction([
      db.patientDocumentUpload.deleteMany({ where: { expiresAt: { lte: now } } }),
      db.loginAttempt.deleteMany({ where: { expiresAt: { lte: now } } }),
      db.passwordRecovery.deleteMany({ where: { expiresAt: { lte: now } } }),
    ]);
    console.log(`Pruned ${uploads.count} staged uploads, ${attempts.count} login counters and ${grants.count} recovery grants.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error("Pruning expired data failed.");
  process.exitCode = 1;
});
