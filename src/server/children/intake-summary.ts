// The one-line summary under the student proforma: branch, diagnoses, services and the UDID check.
// Pure, with no database or framework imports, so the form can use it while the person types.
//
// The UDID item says "format OK" and never "verified": the app cannot check a UDID against the government
// register, only its layout.

import { udidWarning } from "./udid";

export type IntakeSummaryInput = {
  /** The chosen branch's name, or null when none is chosen. */
  branchName: string | null;
  diagnosisCount: number;
  serviceCount: number;
  udidNumber: string;
  dateOfBirth: string;
};

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

export function intakeSummary(input: IntakeSummaryInput): string[] {
  const items = [
    input.branchName ?? "No branch chosen",
    count(input.diagnosisCount, "diagnosis", "diagnoses"),
    count(input.serviceCount, "enrolled service", "enrolled services"),
  ];
  if (input.udidNumber.trim() !== "") {
    const fits = udidWarning(input.udidNumber, input.dateOfBirth || null) === "";
    items.push(fits ? "UDID format OK" : "UDID format needs checking");
  }
  return items;
}
