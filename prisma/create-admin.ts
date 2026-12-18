import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { directDatabaseUrl } from "../src/lib/database-url";

async function main() {
  const { ADMIN_NATIONAL_ID, ADMIN_PASSWORD, ADMIN_NAME, ADMIN_PHONE } = process.env;
  const url = directDatabaseUrl();
  if (!url || !ADMIN_NATIONAL_ID || !/^\d{14}$/.test(ADMIN_NATIONAL_ID) ||
      !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 14 || Buffer.byteLength(ADMIN_PASSWORD) > 72 ||
      ADMIN_PASSWORD.includes(ADMIN_NATIONAL_ID) || !ADMIN_NAME?.trim() || !ADMIN_PHONE?.trim()) {
    throw new Error("Set DATABASE_URL, ADMIN_NATIONAL_ID, ADMIN_PASSWORD, ADMIN_NAME and ADMIN_PHONE.");
  }

  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    await prisma.user.create({
      data: {
        nationalId: ADMIN_NATIONAL_ID,
        passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
        fullNameAr: ADMIN_NAME.trim(),
        phone: ADMIN_PHONE.trim(),
        membershipNo: `FH-ADM-${randomUUID()}`,
        role: "ADMIN",
      },
    });
    console.log("Administrator created.");
  } catch {
    throw new Error("Could not create the administrator. Check the database and whether the account already exists.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
