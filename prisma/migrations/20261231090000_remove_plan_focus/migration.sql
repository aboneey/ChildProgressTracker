-- The focus note on each session of a monthly plan is removed. The column held no data when this was written:
-- no session had a focus note in the database.

ALTER TABLE "PlanSession" DROP COLUMN "focus";
