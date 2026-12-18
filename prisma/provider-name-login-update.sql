ALTER TABLE "User" ALTER COLUMN "nationalId" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "providerLoginName" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_providerLoginName_key" ON "User"("providerLoginName");

WITH provider_names AS (
  SELECT "id", lower(regexp_replace(btrim(normalize("fullNameAr", NFKC)), '[[:space:]]+', ' ', 'g')) AS name
  FROM "User"
  WHERE "role" = 'PROVIDER' AND "providerLoginName" IS NULL
), unique_names AS (
  SELECT name FROM provider_names WHERE char_length(name) BETWEEN 2 AND 120 AND name ~ '[[:alpha:]]'
  GROUP BY name HAVING count(*) = 1
)
UPDATE "User" AS account SET "providerLoginName" = names.name
FROM provider_names AS names JOIN unique_names USING (name)
WHERE account."id" = names."id"
  AND account."providerLoginName" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "User" WHERE "providerLoginName" = names.name);
