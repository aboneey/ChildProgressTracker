-- A finished month is locked at rollover: read-only from then on. Records who locked it and when.
-- The date in this name keeps it after the migrations already applied.

ALTER TYPE "PlanStatus" ADD VALUE 'LOCKED';

ALTER TABLE "MonthlyPlan"
    ADD COLUMN "lockedAt" TIMESTAMP(3),
    ADD COLUMN "lockedById" TEXT;

ALTER TABLE "MonthlyPlan" ADD CONSTRAINT "MonthlyPlan_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
