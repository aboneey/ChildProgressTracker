-- Keyed hash of each child's UDID. The encrypted UDID cannot be compared, so uniqueness and exact-match
-- search use this column instead (see src/server/children/field-crypto.ts). Several children without a UDID
-- are allowed, because NULLs are never equal in a unique index.

ALTER TABLE "Child" ADD COLUMN "udidHash" TEXT;

CREATE UNIQUE INDEX "Child_udidHash_key" ON "Child"("udidHash");
