import assert from "node:assert/strict";
import test from "node:test";
import { nextAdmissionCode } from "./admission-code.ts";

test("the first admission in a year is 001, and the next one counts up from the highest in use", () => {
  assert.equal(nextAdmissionCode(2027, []), "ECDC-2027-001");
  assert.equal(nextAdmissionCode(2027, ["ECDC-2027-014", "ECDC-2027-015"]), "ECDC-2027-016");
});

test("numbers from other years do not count toward this year's sequence", () => {
  assert.equal(nextAdmissionCode(2027, ["ECDC-2026-188", "ECDC-2026-192"]), "ECDC-2027-001");
});

test("a gap in the sequence is not filled: the next number is one more than the highest", () => {
  assert.equal(nextAdmissionCode(2026, ["ECDC-2026-002", "ECDC-2026-141"]), "ECDC-2026-142");
});

test("a code that does not follow the pattern is ignored, and a sequence past 999 is not cut short", () => {
  assert.equal(nextAdmissionCode(2026, ["ECDC-2026-abc", "ATP/2026/015", "ECDC-2026-"]), "ECDC-2026-001");
  assert.equal(nextAdmissionCode(2026, ["ECDC-2026-999"]), "ECDC-2026-1000");
});

test("a generated number never contains a slash", () => {
  assert.doesNotMatch(nextAdmissionCode(2027, ["ECDC-2027-014"]), /\//);
});
