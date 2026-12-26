// Rules for a child's UDID (Unique Disability ID), the number on the government disability card.
// Layout, from the project owner's standard:
//   state code (2 letters, for example MH, or 2 digits, for example 27), district (2 digits),
//   CMO (1 digit), disability type (2 digits), year of birth (4 digits), running number (6 digits),
//   checksum (1 digit). That is 18 characters.
// The checksum method is not known yet, so it is not checked.
//
// The check only warns. A UDID that does not fit is still saved, because the card may be pending.
// No database or framework imports, so the form can use these rules too.

const LAYOUT = /^(?:[A-Z]{2}|\d{2})\d{2}\d\d{2}(\d{4})\d{6}\d$/;
const DATE_ONLY = /^(\d{4})-\d{2}-\d{2}$/;

export const UDID_LAYOUT_WARNING =
  "A UDID has 18 characters: a 2-letter or 2-digit state code, then 16 digits. Check the number against the card.";

export function normalizeUdid(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

// Returns a warning, or "" when the UDID fits the layout (or when none is given). The birth year in the
// UDID should be the year of the child's date of birth; that is checked when the date is known.
export function udidWarning(raw: string, dateOfBirth: string | null): string {
  const udid = normalizeUdid(raw);
  if (udid === "") {
    return "";
  }
  const match = LAYOUT.exec(udid);
  if (!match) {
    return UDID_LAYOUT_WARNING;
  }
  const birthYear = DATE_ONLY.exec(dateOfBirth ?? "")?.[1];
  if (birthYear !== undefined && birthYear !== match[1]) {
    return `The birth year in the UDID (${match[1]}) does not match the date of birth (${birthYear}).`;
  }
  return "";
}
