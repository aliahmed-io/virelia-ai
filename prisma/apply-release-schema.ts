import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { directDatabaseUrl } from "../src/lib/database-url";
import { INITIAL_CATEGORIES, INITIAL_DOCTOR_SUB_SPECIALTIES } from "../src/lib/mock-data";

async function main() {
  const url = directDatabaseUrl();
  if (!url) throw new Error("Connect the Vercel production DATABASE_URL and try again.");

  const connection = new URL(url);
  if (process.env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(connection.hostname)) {
    throw new Error("Vercel requires a hosted PostgreSQL server.");
  }

  const db = new PrismaClient({ datasourceUrl: url });
  try {
    const [schema] = await db.$queryRaw<{ ready: boolean; empty: boolean }[]>`
      SELECT (to_regclass('"User"') IS NOT NULL
         AND to_regclass('"Category"') IS NOT NULL
         AND to_regclass('"PatientDocument"') IS NOT NULL
         AND to_regtype('"CompanyType"') IS NOT NULL) AS ready,
         NOT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
         ) AS empty
    `;
    const initialize = process.argv.includes("--initialize-empty");
    if (!schema?.ready) {
      if (!schema?.empty || !initialize) {
        throw new Error("Initialize the PostgreSQL schema before applying this release update.");
      }
      execFileSync(process.execPath, [
        resolve("node_modules/prisma/build/index.js"), "db", "push", "--skip-generate",
      ], { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
      console.log("Initialized the Family Health PostgreSQL schema.");
    }

    if (initialize && await db.category.count() === 0) {
      await db.$transaction([
        db.category.createMany({ data: INITIAL_CATEGORIES, skipDuplicates: true }),
        db.category.createMany({ data: INITIAL_DOCTOR_SUB_SPECIALTIES, skipDuplicates: true }),
      ]);
      console.log("Initialized the Family Health directory categories.");
    }

    for (const file of ["directory-update.sql", "document-upload-update.sql", "account-security-update.sql", "release-security-update.sql", "provider-accounts-update.sql", "provider-name-login-update.sql"]) {
      const sql = await readFile(resolve("prisma", file), "utf8");
      for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) {
        await db.$executeRawUnsafe(statement);
      }
    }
    console.log("Family Health additive schema update applied.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof Error && error.constructor === Error) console.error(error.message);
  else console.error("Could not connect to PostgreSQL or apply the release schema. Check project settings and database permissions.");
  process.exitCode = 1;
});
