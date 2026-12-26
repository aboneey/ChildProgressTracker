// What the audit log records about a child at one point in time. Pure, so the shape can be tested without
// a database. The therapy and therapist lists are sorted, so reordering them is not logged as a change.

import type { AuditValues } from "@/server/audit/log";
import type { Pairing } from "./eligibility";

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
): AuditValues {
  return {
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
}
