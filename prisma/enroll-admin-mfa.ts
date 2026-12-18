import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { authenticatorSetupKey, encryptAdminSecret } from "../src/lib/admin-mfa";
import { directDatabaseUrl } from "../src/lib/database-url";

async function main() {
  const database = directDatabaseUrl();
  const adminId = process.env.MFA_ADMIN_ID;
  if (!database || !adminId) throw new Error("Specify the database and internal administrator ID.");
  const prisma = new PrismaClient({ datasourceUrl: database });
  try {
    const secret = randomBytes(20);
    const adminMfaSecret = encryptAdminSecret(secret, adminId);
    await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: adminId, role: "ADMIN", isActive: true, isDeceased: false },
        data: { adminMfaSecret, adminMfaLastStep: null, sessionVersion: { increment: 1 } },
      });
      if (result.count !== 1) throw new Error("No eligible administrator");
      await tx.accountEvent.create({ data: { actorId: adminId, subjectId: adminId, kind: "ADMIN_MFA_PROVISIONED" } });
    });
    console.log(authenticatorSetupKey(secret));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error("Administrator authenticator provisioning failed.");
  process.exitCode = 1;
});
