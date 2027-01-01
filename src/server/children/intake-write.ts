// Writes one student proforma save: the child, its diagnoses and enrolled services, and one audit entry.
// It runs inside the caller's transaction, so a failed save leaves nothing behind. Sensitive values are
// encrypted here, and the UDID is stored with its keyed hash so that it can be unique and searched.

import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/server/audit/log";
import { childAuditValues } from "./audit";
import type { Pairing } from "./eligibility";
import { encryptField, udidHashOf } from "./field-crypto";
import type { IntakeMode, IntakeValue } from "./intake";
import { addMissingSessions } from "@/server/plans/session-sync";

export type IntakeWrite = {
  actorId: string;
  mode: IntakeMode;
  /** Null when the proforma creates the child. */
  childId: string | null;
  value: IntakeValue;
  /** First day of the current month, for example "2026-12-01". */
  currentMonth: string;
};

export type IntakeWriteResult = { error: string; childId: string };

const NOT_FOUND = "That child was not found.";

function dated(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export async function writeIntake(tx: Prisma.TransactionClient, input: IntakeWrite): Promise<IntakeWriteResult> {
  const { value } = input;
  const before =
    input.childId === null
      ? null
      : await tx.child.findUnique({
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
            fatherName: true,
            motherName: true,
            contactNumber: true,
            address: true,
            udidNumber: true,
            otherDiagnosisText: true,
            otherServiceText: true,
            intakeStatus: true,
            diagnoses: { select: { diagnosisId: true } },
            therapies: { select: { therapyId: true, therapists: { select: { userId: true } } } },
          },
        });
  if (input.childId !== null && before === null) {
    return { error: NOT_FOUND, childId: "" };
  }

  const savedTherapyIds = before?.therapies.map((enrolment) => enrolment.therapyId) ?? [];
  const savedDiagnosisIds = before?.diagnoses.map((link) => link.diagnosisId) ?? [];
  const pairings: Pairing[] = (before?.therapies ?? []).flatMap((enrolment) =>
    enrolment.therapists.map((link) => ({ therapyId: enrolment.therapyId, userId: link.userId })),
  );

  // A service cannot be dropped while a therapist works on it: removing the enrolment would remove the pairing.
  const dropped = savedTherapyIds.filter((id) => !value.therapyIds.includes(id));
  if (before?.therapies.some((enrolment) => dropped.includes(enrolment.therapyId) && enrolment.therapists.length > 0)) {
    return { error: "Remove the therapist for a service before dropping that service.", childId: "" };
  }
  if (before && before.branchId !== value.branchId && pairings.length > 0) {
    return { error: "Remove the child's therapists before changing the branch.", childId: "" };
  }

  const udidHash = udidHashOf(value.udidNumber);
  if (udidHash !== null) {
    const clash = await tx.child.findFirst({
      where: { udidHash, id: { not: input.childId ?? "" } },
      select: { id: true },
    });
    if (clash) {
      return { error: "This UDID is already recorded for another child.", childId: "" };
    }
  }

  const stored = {
    code: value.code,
    name: value.name,
    dateOfBirth: dated(value.dateOfBirth),
    enrolledOn: dated(value.enrolledOn),
    status: value.status,
    retained: value.retained,
    specialistId: value.specialistId,
    branchId: value.branchId,
    fatherName: value.fatherName,
    motherName: value.motherName,
    contactNumber: encryptField(value.contactNumber),
    address: encryptField(value.address),
    udidNumber: encryptField(value.udidNumber),
    udidHash,
    otherDiagnosisText: value.otherDiagnosisText,
    otherServiceText: value.otherServiceText,
    intakeStatus: value.intakeStatus,
  };
  const child =
    input.childId === null
      ? await tx.child.create({ data: stored })
      : await tx.child.update({ where: { id: input.childId }, data: stored });

  const droppedDiagnoses = savedDiagnosisIds.filter((id) => !value.diagnosisIds.includes(id));
  if (droppedDiagnoses.length > 0) {
    await tx.childDiagnosis.deleteMany({
      where: { childId: child.id, diagnosisId: { in: droppedDiagnoses } },
    });
  }
  const addedDiagnoses = value.diagnosisIds.filter((id) => !savedDiagnosisIds.includes(id));
  if (addedDiagnoses.length > 0) {
    await tx.childDiagnosis.createMany({
      data: addedDiagnoses.map((diagnosisId) => ({ childId: child.id, diagnosisId, addedById: input.actorId })),
    });
  }

  if (dropped.length > 0) {
    await tx.childTherapyEnrollment.deleteMany({ where: { childId: child.id, therapyId: { in: dropped } } });
  }
  const addedTherapies = value.therapyIds.filter((id) => !savedTherapyIds.includes(id));
  if (addedTherapies.length > 0) {
    await tx.childTherapyEnrollment.createMany({
      data: addedTherapies.map((therapyId) => ({ childId: child.id, therapyId })),
    });
  }

  // The child's open plans get a session for any enrolled service they do not have yet.
  await addMissingSessions(tx, { childId: child.id, currentMonth: input.currentMonth });

  await writeAudit(tx, {
    actorId: input.actorId,
    action: `child.intake.${input.mode}`,
    entityType: "Child",
    entityId: child.id,
    childId: child.id,
    before: before
      ? childAuditValues(
          {
            code: before.code,
            name: before.name,
            dateOfBirth: isoDate(before.dateOfBirth),
            enrolledOn: isoDate(before.enrolledOn),
            status: before.status,
            retained: before.retained,
            specialistId: before.specialistId,
            branchId: before.branchId,
          },
          savedTherapyIds,
          pairings,
          {
            fatherName: before.fatherName,
            motherName: before.motherName,
            contactNumber: before.contactNumber,
            address: before.address,
            udidNumber: before.udidNumber,
            otherDiagnosisText: before.otherDiagnosisText,
            otherServiceText: before.otherServiceText,
            intakeStatus: before.intakeStatus,
            diagnosisIds: savedDiagnosisIds,
          },
        )
      : undefined,
    after: childAuditValues(
      {
        code: value.code,
        name: value.name,
        dateOfBirth: value.dateOfBirth,
        enrolledOn: value.enrolledOn,
        status: value.status,
        retained: value.retained,
        specialistId: value.specialistId,
        branchId: value.branchId,
      },
      value.therapyIds,
      pairings,
      {
        fatherName: value.fatherName,
        motherName: value.motherName,
        contactNumber: value.contactNumber,
        address: value.address,
        udidNumber: value.udidNumber,
        otherDiagnosisText: value.otherDiagnosisText,
        otherServiceText: value.otherServiceText,
        intakeStatus: value.intakeStatus,
        diagnosisIds: value.diagnosisIds,
      },
    ),
  });

  return { error: "", childId: child.id };
}
