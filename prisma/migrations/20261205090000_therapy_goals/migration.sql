-- The goals each therapy works on, and the goals placed in a monthly plan's sessions.
-- A therapy or goal that a plan uses cannot be deleted; a goal is retired instead.

CREATE TABLE "TherapyGoal" (
    "id" TEXT NOT NULL,
    "therapyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleKey" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TherapyGoal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlanSessionGoal" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "goalId" TEXT,
    "title" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlanSessionGoal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TherapyGoal_therapyId_titleKey_key" ON "TherapyGoal"("therapyId", "titleKey");

CREATE INDEX "TherapyGoal_therapyId_active_sortOrder_idx" ON "TherapyGoal"("therapyId", "active", "sortOrder");

CREATE UNIQUE INDEX "PlanSessionGoal_planId_goalId_key" ON "PlanSessionGoal"("planId", "goalId");

CREATE INDEX "PlanSessionGoal_sessionId_idx" ON "PlanSessionGoal"("sessionId");

CREATE INDEX "PlanSessionGoal_goalId_idx" ON "PlanSessionGoal"("goalId");

ALTER TABLE "TherapyGoal" ADD CONSTRAINT "TherapyGoal_therapyId_fkey" FOREIGN KEY ("therapyId") REFERENCES "Therapy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MonthlyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PlanSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "TherapyGoal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
