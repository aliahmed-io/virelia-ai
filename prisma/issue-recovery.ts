import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { directDatabaseUrl } from "../src/lib/database-url";

const db = new PrismaClient({ datasourceUrl: directDatabaseUrl() });

async function issueRecovery() {
  const { VERIFIED_PATIENT_ID, RECOVERY_OPERATOR_ID } = process.env;
  if (!VERIFIED_PATIENT_ID || !RECOVERY_OPERATOR_ID || !directDatabaseUrl()) {
    throw new Error("The database, verified patient and recovery operator are required.");
  }
  const code = randomBytes(24).toString("base64url");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 60_000);
  await db.$transaction(async (tx) => {
    const operator = await tx.user.findUniqueOrThrow({
      where: { id: RECOVERY_OPERATOR_ID, role: "ADMIN", isActive: true, isDeceased: false },
    });
    const patient = await tx.user.findUniqueOrThrow({
      where: { id: VERIFIED_PATIENT_ID, role: "PATIENT", isActive: true, isDeceased: false },
    });
    const grant = { codeHash, expiresAt, sessionVersion: patient.sessionVersion };
    await tx.passwordRecovery.upsert({
      where: { userId: patient.id },
      create: { userId: patient.id, ...grant },
      update: grant,
    });
    await tx.accountEvent.create({
      data: { actorId: operator.id, subjectId: patient.id, kind: "RECOVERY_ISSUED" },
    });
  });
  process.stdout.write(`${code}\n`);
}

issueRecovery().catch(() => {
  console.error("Could not issue a recovery code.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
