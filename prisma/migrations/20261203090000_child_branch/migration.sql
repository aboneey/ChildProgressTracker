-- Every child belongs to one branch.
--
-- Existing children have no branch recorded, so they are assigned to the Attapur branch
-- (the first branch on the proforma). An administrator should correct any that belong
-- elsewhere. If the Attapur row no longer exists and children are present, the migration
-- stops rather than guessing.

ALTER TABLE "Child" ADD COLUMN "branchId" TEXT;

DO $$
DECLARE
    default_branch TEXT;
BEGIN
    SELECT "id" INTO default_branch FROM "Branch" WHERE "key" = 'attapur';
    IF default_branch IS NULL AND EXISTS (SELECT 1 FROM "Child") THEN
        RAISE EXCEPTION 'Cannot assign existing children to a branch: the Attapur branch is missing. Recreate it, then run the migration again.';
    END IF;
    UPDATE "Child" SET "branchId" = default_branch WHERE "branchId" IS NULL;
END $$;

ALTER TABLE "Child" ALTER COLUMN "branchId" SET NOT NULL;

CREATE INDEX "Child_branchId_idx" ON "Child"("branchId");

ALTER TABLE "Child" ADD CONSTRAINT "Child_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
