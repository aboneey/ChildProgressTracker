-- Therapists belong to one branch (specialists and administrators do not need one).
-- Plans get a status: DRAFT (being prepared), ACTIVE (approved for the month), PAUSED (set by the
-- specialist). Existing plans start as DRAFT. Existing therapists have no branch until an
-- administrator sets one, and the child form will not offer them until then.

CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED');

ALTER TABLE "User" ADD COLUMN "branchId" TEXT;

ALTER TABLE "MonthlyPlan" ADD COLUMN "approvedAt" TIMESTAMP(3),
ADD COLUMN "approvedById" TEXT,
ADD COLUMN "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT';

ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MonthlyPlan" ADD CONSTRAINT "MonthlyPlan_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
