-- A child's enrolment in therapies. Children are never deleted (retention), so the cascade
-- from Child only matters for an explicit purge. A therapy that a child is enrolled for
-- cannot be deleted.

CREATE TABLE "ChildTherapyEnrollment" (
    "childId" TEXT NOT NULL,
    "therapyId" TEXT NOT NULL,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildTherapyEnrollment_pkey" PRIMARY KEY ("childId","therapyId")
);

CREATE INDEX "ChildTherapyEnrollment_therapyId_idx" ON "ChildTherapyEnrollment"("therapyId");

ALTER TABLE "ChildTherapyEnrollment" ADD CONSTRAINT "ChildTherapyEnrollment_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildTherapyEnrollment" ADD CONSTRAINT "ChildTherapyEnrollment_therapyId_fkey" FOREIGN KEY ("therapyId") REFERENCES "Therapy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
