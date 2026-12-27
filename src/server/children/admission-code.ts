// The admission number, generated when a student is first saved (decision D4): ECDC-<year>-<sequence>, for
// example ECDC-2027-014. The year is the year of the date of admission. The sequence counts up across the
// centre for that year, in both branches. No "/" is used. No database or framework imports.

export const ADMISSION_PREFIX = "ECDC";

export function admissionYearPrefix(year: number): string {
  return `${ADMISSION_PREFIX}-${year}-`;
}

// The next admission number for a year, given the admission numbers already in use. Numbers for other years,
// and anything that does not follow the pattern, are ignored.
export function nextAdmissionCode(year: number, existingCodes: readonly string[]): string {
  const prefix = admissionYearPrefix(year);
  let highest = 0;
  for (const code of existingCodes) {
    if (!code.startsWith(prefix)) {
      continue;
    }
    const sequence = Number(code.slice(prefix.length));
    if (Number.isInteger(sequence) && sequence > highest) {
      highest = sequence;
    }
  }
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}
