-- Administrator-managed catalogues: branches, medical diagnoses, and therapies.
-- Children are linked to these in a later migration.

CREATE TYPE "TherapyKind" AS ENUM ('THERAPY', 'EDUCATION', 'TRAINING', 'OTHER');

CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Diagnosis" (
    "id" TEXT NOT NULL,
    "key" TEXT,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isOther" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Diagnosis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Therapy" (
    "id" TEXT NOT NULL,
    "key" TEXT,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "kind" "TherapyKind" NOT NULL DEFAULT 'THERAPY',
    "takesGoals" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isOther" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Therapy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Branch_key_key" ON "Branch"("key");
CREATE INDEX "Branch_active_sortOrder_idx" ON "Branch"("active", "sortOrder");

CREATE UNIQUE INDEX "Diagnosis_key_key" ON "Diagnosis"("key");
CREATE INDEX "Diagnosis_active_sortOrder_idx" ON "Diagnosis"("active", "sortOrder");

CREATE UNIQUE INDEX "Therapy_key_key" ON "Therapy"("key");
CREATE INDEX "Therapy_active_sortOrder_idx" ON "Therapy"("active", "sortOrder");

-- Rules Prisma cannot express. Kept here so the database enforces them even if
-- application code has a bug.

-- Names are unique ignoring case, so "asd" cannot sit next to "ASD".
CREATE UNIQUE INDEX "Branch_name_lower_key" ON "Branch" (lower("name"));
CREATE UNIQUE INDEX "Diagnosis_name_lower_key" ON "Diagnosis" (lower("name"));
CREATE UNIQUE INDEX "Therapy_name_lower_key" ON "Therapy" (lower("name"));

-- Short codes are unique ignoring case where present.
CREATE UNIQUE INDEX "Diagnosis_code_lower_key" ON "Diagnosis" (lower("code")) WHERE "code" IS NOT NULL;
CREATE UNIQUE INDEX "Therapy_code_lower_key" ON "Therapy" (lower("code")) WHERE "code" IS NOT NULL;

-- At most one "Others / specify" row per catalogue.
CREATE UNIQUE INDEX "Diagnosis_one_other_key" ON "Diagnosis" ("isOther") WHERE "isOther";
CREATE UNIQUE INDEX "Therapy_one_other_key" ON "Therapy" ("isOther") WHERE "isOther";

-- Names and codes cannot be blank or padded.
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_name_clean" CHECK ("name" = btrim("name") AND "name" <> '');
ALTER TABLE "Diagnosis" ADD CONSTRAINT "Diagnosis_name_clean" CHECK ("name" = btrim("name") AND "name" <> '');
ALTER TABLE "Diagnosis" ADD CONSTRAINT "Diagnosis_code_clean" CHECK ("code" IS NULL OR ("code" = btrim("code") AND "code" <> ''));
ALTER TABLE "Therapy" ADD CONSTRAINT "Therapy_name_clean" CHECK ("name" = btrim("name") AND "name" <> '');
ALTER TABLE "Therapy" ADD CONSTRAINT "Therapy_code_clean" CHECK ("code" IS NULL OR ("code" = btrim("code") AND "code" <> ''));

-- The "Others / specify" therapy is a placeholder, not a programme: it is of kind OTHER,
-- takes no goals, and is never retired. Every other therapy is not of kind OTHER.
ALTER TABLE "Therapy" ADD CONSTRAINT "Therapy_other_shape" CHECK (
    ("isOther" AND "kind" = 'OTHER' AND NOT "takesGoals" AND "active")
    OR (NOT "isOther" AND "kind" <> 'OTHER')
);

-- The "Others / specify" diagnosis is never retired.
ALTER TABLE "Diagnosis" ADD CONSTRAINT "Diagnosis_other_active" CHECK (NOT "isOther" OR "active");
