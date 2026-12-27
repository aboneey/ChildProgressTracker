-- Progress on each goal of a monthly plan: where it starts, the percent reported for the month, a specialist
-- note, and who reported it and when. Percents are in steps of 10 from 0 to 100. Null means not yet reported.
-- Existing goals start at 0% and are unreported.

ALTER TABLE "PlanSessionGoal"
    ADD COLUMN "baselinePercent" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "progressPercent" INTEGER,
    ADD COLUMN "progressNote" TEXT,
    ADD COLUMN "progressReportedById" TEXT,
    ADD COLUMN "progressReportedAt" TIMESTAMP(3);

ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_baseline_steps" CHECK (
    "baselinePercent" BETWEEN 0 AND 100 AND "baselinePercent" % 10 = 0
);

ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_progress_steps" CHECK (
    "progressPercent" IS NULL OR ("progressPercent" BETWEEN 0 AND 100 AND "progressPercent" % 10 = 0)
);

ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_progress_note_length" CHECK (
    "progressNote" IS NULL OR char_length("progressNote") <= 1000
);

ALTER TABLE "PlanSessionGoal" ADD CONSTRAINT "PlanSessionGoal_progressReportedById_fkey" FOREIGN KEY ("progressReportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
