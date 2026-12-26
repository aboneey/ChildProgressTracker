-- Which therapists are qualified to deliver each therapy. Separate from "ChildAssignment",
-- which records who serves a particular child.

CREATE TABLE "TherapistTherapy" (
    "userId" TEXT NOT NULL,
    "therapyId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TherapistTherapy_pkey" PRIMARY KEY ("userId","therapyId")
);

CREATE INDEX "TherapistTherapy_therapyId_idx" ON "TherapistTherapy"("therapyId");

ALTER TABLE "TherapistTherapy" ADD CONSTRAINT "TherapistTherapy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TherapistTherapy" ADD CONSTRAINT "TherapistTherapy_therapyId_fkey" FOREIGN KEY ("therapyId") REFERENCES "Therapy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
