-- The therapist chosen for each enrolled therapy of a child. The composite foreign key means a
-- therapist can only be attached to a therapy the child is actually enrolled for, and removing
-- the enrolment removes the attachment.
--
-- ChildAssignment, which drives access, is now derived from these rows when a child is saved.
-- Existing ChildAssignment rows are left in place; any therapist without a therapy is dropped
-- the next time that child is saved, and the child form warns about them first.

CREATE TABLE "ChildTherapist" (
    "childId" TEXT NOT NULL,
    "therapyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildTherapist_pkey" PRIMARY KEY ("childId","therapyId","userId")
);

CREATE INDEX "ChildTherapist_userId_idx" ON "ChildTherapist"("userId");

ALTER TABLE "ChildTherapist" ADD CONSTRAINT "ChildTherapist_childId_therapyId_fkey" FOREIGN KEY ("childId", "therapyId") REFERENCES "ChildTherapyEnrollment"("childId", "therapyId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildTherapist" ADD CONSTRAINT "ChildTherapist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
