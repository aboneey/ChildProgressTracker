CREATE TYPE "ChildStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "Child" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "enrolledOn" DATE NOT NULL,
    "status" "ChildStatus" NOT NULL DEFAULT 'ACTIVE',
    "retained" BOOLEAN NOT NULL DEFAULT true,
    "specialistId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Child_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Child_code_key" ON "Child"("code");
CREATE INDEX "Child_specialistId_idx" ON "Child"("specialistId");
CREATE INDEX "Child_status_idx" ON "Child"("status");

CREATE TABLE "ChildAssignment" (
    "childId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildAssignment_pkey" PRIMARY KEY ("childId","userId")
);

CREATE INDEX "ChildAssignment_userId_idx" ON "ChildAssignment"("userId");

ALTER TABLE "Child" ADD CONSTRAINT "Child_specialistId_fkey" FOREIGN KEY ("specialistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChildAssignment" ADD CONSTRAINT "ChildAssignment_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildAssignment" ADD CONSTRAINT "ChildAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
