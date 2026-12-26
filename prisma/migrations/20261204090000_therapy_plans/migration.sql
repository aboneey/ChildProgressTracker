-- A child's therapy plan for one calendar month, and the session for each therapy in it.
-- A child cannot be deleted while a plan exists (plans are clinical records).

CREATE TABLE "MonthlyPlan" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlanSession" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "therapyId" TEXT NOT NULL,
    "therapistId" TEXT,
    "focus" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlanSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MonthlyPlan_childId_month_key" ON "MonthlyPlan"("childId", "month");

CREATE UNIQUE INDEX "PlanSession_planId_therapyId_key" ON "PlanSession"("planId", "therapyId");

CREATE INDEX "PlanSession_therapistId_idx" ON "PlanSession"("therapistId");

ALTER TABLE "MonthlyPlan" ADD CONSTRAINT "MonthlyPlan_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MonthlyPlan" ADD CONSTRAINT "MonthlyPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanSession" ADD CONSTRAINT "PlanSession_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MonthlyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlanSession" ADD CONSTRAINT "PlanSession_therapyId_fkey" FOREIGN KEY ("therapyId") REFERENCES "Therapy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanSession" ADD CONSTRAINT "PlanSession_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
