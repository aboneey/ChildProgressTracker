import assert from "node:assert/strict";
import test from "node:test";
import { intakeSummary } from "./intake-summary.ts";

const base = { branchName: "Attapur", diagnosisCount: 3, serviceCount: 5, udidNumber: "", dateOfBirth: "2022-05-01" };

test("the summary names the branch, then counts the diagnoses and the enrolled services", () => {
  assert.deepEqual(intakeSummary(base), ["Attapur", "3 diagnoses", "5 enrolled services"]);
});

test("a single diagnosis or service is not pluralised", () => {
  assert.deepEqual(intakeSummary({ ...base, diagnosisCount: 1, serviceCount: 1 }), [
    "Attapur",
    "1 diagnosis",
    "1 enrolled service",
  ]);
});

test("with no branch chosen, the summary says so", () => {
  assert.equal(intakeSummary({ ...base, branchName: null })[0], "No branch chosen");
});

test("a UDID is shown only once one is typed", () => {
  assert.equal(intakeSummary(base).length, 3);
  assert.equal(intakeSummary({ ...base, udidNumber: "   " }).length, 3);
});

test("a UDID with the right layout is reported as a format check, not as verified", () => {
  const items = intakeSummary({ ...base, udidNumber: "MH0410220220123456" });
  assert.equal(items[3], "UDID format OK");
  assert.ok(!items.join(" ").toLowerCase().includes("verified"));
});

test("a UDID that does not fit the layout asks for a check", () => {
  assert.equal(intakeSummary({ ...base, udidNumber: "TS141022022004819" })[3], "UDID format needs checking");
});

test("a UDID whose birth year does not match the date of birth asks for a check", () => {
  assert.equal(intakeSummary({ ...base, udidNumber: "MH0410219950123456" })[3], "UDID format needs checking");
});
