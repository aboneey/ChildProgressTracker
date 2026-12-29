-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'APPROVED');

-- CreateTable
CREATE TABLE "ProgressReport" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "source" JSONB NOT NULL,
    "text" JSONB NOT NULL,
    "revision" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "ProgressReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProgressReport_planId_version_key" ON "ProgressReport"("planId", "version");

-- AddForeignKey
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MonthlyPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A report is approved by someone at some time, or neither is set.
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_approval_check" CHECK (
  ("status" = 'APPROVED') = ("approvedAt" IS NOT NULL AND "approvedById" IS NOT NULL)
);
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_version_check" CHECK ("version" >= 1);

-- Parents may already hold an approved report, so it is never changed or deleted. A correction is a new version.
CREATE FUNCTION "progress_report_approved_is_final"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'An approved progress report cannot be changed or deleted.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ProgressReport_approved_is_final"
  BEFORE UPDATE OR DELETE ON "ProgressReport"
  FOR EACH ROW WHEN (OLD."status" = 'APPROVED')
  EXECUTE FUNCTION "progress_report_approved_is_final"();
