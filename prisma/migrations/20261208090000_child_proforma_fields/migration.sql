-- Student proforma fields on Child (intake sections B to D), and the diagnoses recorded for a child.
--
-- UDID, contact number and address are encrypted by the application before they are stored, so their
-- columns hold ciphertext (see src/server/children/field-crypto.ts). Existing children start as DRAFT,
-- because they were entered before these fields existed.

CREATE TYPE "IntakeStatus" AS ENUM ('DRAFT', 'COMPLETE');
CREATE TYPE "TrackingCadence" AS ENUM ('MONTHLY');

ALTER TABLE "Child"
    ADD COLUMN "fatherName" TEXT,
    ADD COLUMN "motherName" TEXT,
    ADD COLUMN "contactNumber" TEXT,
    ADD COLUMN "address" TEXT,
    ADD COLUMN "udidNumber" TEXT,
    ADD COLUMN "otherDiagnosisText" TEXT,
    ADD COLUMN "otherServiceText" TEXT,
    ADD COLUMN "intakeStatus" "IntakeStatus" NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN "trackingCadence" "TrackingCadence" NOT NULL DEFAULT 'MONTHLY';

CREATE TABLE "ChildDiagnosis" (
    "childId" TEXT NOT NULL,
    "diagnosisId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addedById" TEXT,

    CONSTRAINT "ChildDiagnosis_pkey" PRIMARY KEY ("childId","diagnosisId")
);

CREATE INDEX "ChildDiagnosis_diagnosisId_idx" ON "ChildDiagnosis"("diagnosisId");

ALTER TABLE "ChildDiagnosis" ADD CONSTRAINT "ChildDiagnosis_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildDiagnosis" ADD CONSTRAINT "ChildDiagnosis_diagnosisId_fkey" FOREIGN KEY ("diagnosisId") REFERENCES "Diagnosis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChildDiagnosis" ADD CONSTRAINT "ChildDiagnosis_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
