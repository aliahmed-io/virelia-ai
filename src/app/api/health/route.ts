import { prisma } from "@/lib/prisma";
import { sessionSigningKey } from "@/lib/session-secret";
import { databaseUrl } from "@/lib/database-url";
import { adminMfaConfigured } from "@/lib/admin-mfa";
import { scannerConfigured } from "@/lib/document-scanner";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (process.env.NODE_ENV === "production" &&
      (!databaseUrl() || !sessionSigningKey() || !adminMfaConfigured() || !scannerConfigured())) {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }

  try {
    await prisma.$queryRaw`
      SELECT 'CHEMOTHERAPY_SUPPLY'::"CompanyType", "User"."sessionVersion", "User"."adminMfaSecret",
             "User"."adminMfaLastStep", "PatientDocument"."scannedAt", "User"."providerId",
             "User"."providerLoginName", 'PROVIDER'::"Role"
      FROM "Category" CROSS JOIN "PatientDocumentUpload" CROSS JOIN "User" CROSS JOIN "AccountEvent"
      CROSS JOIN "LoginAttempt" CROSS JOIN "PasswordRecovery" CROSS JOIN "PatientDocument"
      LIMIT 0
    `;
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
