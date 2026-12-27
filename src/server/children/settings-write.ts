// Writes one save of the profile and therapy settings: the lead specialist, the therapist for each service,
// the access that follows from those therapists, and one audit entry. It runs inside the caller's
// transaction, so a failed save leaves nothing behind.

import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/server/audit/log";
import { childAuditValues } from "./audit";
import { assignedUserIds, pairingKey, type Pairing } from "./eligibility";

export type SettingsWrite = {
  actorId: string;
  childId: string;
  specialistId: string;
  pairings: Pairing[];
};

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export async function writeSettings(
  tx: Prisma.TransactionClient,
  input: SettingsWrite,
): Promise<{ error: string }> {
  const before = await tx.child.findUnique({
    where: { id: input.childId },
    select: {
      code: true,
      name: true,
      dateOfBirth: true,
      enrolledOn: true,
      status: true,
      retained: true,
      specialistId: true,
      branchId: true,
      therapies: { select: { therapyId: true, therapists: { select: { userId: true } } } },
    },
  });
  if (!before) {
    return { error: "That child was not found." };
  }

  const savedTherapyIds = before.therapies.map((enrolment) => enrolment.therapyId);
  const savedPairings: Pairing[] = before.therapies.flatMap((enrolment) =>
    enrolment.therapists.map((link) => ({ therapyId: enrolment.therapyId, userId: link.userId })),
  );

  const nextKeys = new Set(input.pairings.map(pairingKey));
  for (const pairing of savedPairings.filter((item) => !nextKeys.has(pairingKey(item)))) {
    await tx.childTherapist.deleteMany({
      where: { childId: input.childId, therapyId: pairing.therapyId, userId: pairing.userId },
    });
  }
  const savedKeys = new Set(savedPairings.map(pairingKey));
  const added = input.pairings.filter((item) => !savedKeys.has(pairingKey(item)));
  if (added.length > 0) {
    await tx.childTherapist.createMany({
      data: added.map((item) => ({ childId: input.childId, ...item })),
    });
  }

  // Access follows the pairings: a therapist works with the child only while paired with one of its services.
  await tx.childAssignment.deleteMany({ where: { childId: input.childId } });
  const assigned = assignedUserIds(input.pairings);
  if (assigned.length > 0) {
    await tx.childAssignment.createMany({
      data: assigned.map((userId) => ({ childId: input.childId, userId })),
    });
  }

  if (input.specialistId !== before.specialistId) {
    await tx.child.update({ where: { id: input.childId }, data: { specialistId: input.specialistId } });
  }

  const core = {
    code: before.code,
    name: before.name,
    dateOfBirth: isoDate(before.dateOfBirth),
    enrolledOn: isoDate(before.enrolledOn),
    status: before.status,
    retained: before.retained,
    branchId: before.branchId,
  };
  await writeAudit(tx, {
    actorId: input.actorId,
    action: "child.settings.save",
    entityType: "Child",
    entityId: input.childId,
    childId: input.childId,
    before: childAuditValues({ ...core, specialistId: before.specialistId }, savedTherapyIds, savedPairings),
    after: childAuditValues({ ...core, specialistId: input.specialistId }, savedTherapyIds, input.pairings),
  });

  return { error: "" };
}
