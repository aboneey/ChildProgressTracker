// What the audit log records about a child at one point in time. Pure, so the shape can be tested without
// a database. The therapy and therapist lists are sorted, so reordering them is not logged as a change.
// Sensitive intake fields (UDID, contact number, address) are passed in as they are; the audit log hides
// their values (audit/log.ts), but still records that they changed.

import type { AuditValues } from "@/server/audit/log";
import type { Pairing } from "./eligibility";

export type IntakeAuditFields = {
  fatherName: string | null;
  motherName: string | null;
  contactNumber: string | null;
  address: string | null;
  udidNumber: string | null;
  otherDiagnosisText: string | null;
  otherServiceText: string | null;
  intakeStatus: string;
  diagnosisIds: readonly string[];
};

export function childAuditValues(
  child: {
    code: string;
    name: string;
    dateOfBirth: string;
    enrolledOn: string;
    status: string;
    retained: boolean;
    specialistId: string;
    branchId: string;
  },
  therapyIds: readonly string[],
  pairings: readonly Pairing[],
  intake?: IntakeAuditFields,
): AuditValues {
  const values: AuditValues = {
    code: child.code,
    name: child.name,
    dateOfBirth: child.dateOfBirth,
    enrolledOn: child.enrolledOn,
    status: child.status,
    retained: child.retained,
    specialistId: child.specialistId,
    branchId: child.branchId,
    therapies: [...therapyIds].sort().join(","),
    therapists: pairings.map((pairing) => `${pairing.therapyId}:${pairing.userId}`).sort().join(","),
  };
  if (intake) {
    values.fatherName = intake.fatherName;
    values.motherName = intake.motherName;
    values.contactNumber = intake.contactNumber;
    values.address = intake.address;
    values.udidNumber = intake.udidNumber;
    values.otherDiagnosisText = intake.otherDiagnosisText;
    values.otherServiceText = intake.otherServiceText;
    values.intakeStatus = intake.intakeStatus;
    values.diagnoses = [...intake.diagnosisIds].sort().join(",");
  }
  return values;
}
