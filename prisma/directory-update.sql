-- Apply to an existing database after reviewing the changes.
ALTER TYPE "CompanyType" ADD VALUE IF NOT EXISTS 'CHEMOTHERAPY_SUPPLY';

INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "iconName", "sortOrder")
VALUES ('fh-nursing-category', 'nursing', 'الخدمات التمريضية', 'Nursing services', 'HeartPulse', 8)
ON CONFLICT ("slug") DO NOTHING;
