import assert from "node:assert/strict";
import test from "node:test";
import { childAuditValues } from "./audit.ts";

const child = {
  code: "ECDC-2027-014",
  name: "Aarav Sharma",
  dateOfBirth: "2022-05-01",
  enrolledOn: "2027-01-04",
  status: "ACTIVE",
  retained: true,
  specialistId: "spec-1",
  branchId: "branch-1",
};

test("the child's stored fields, therapies and therapists are recorded", () => {
  assert.deepEqual(
    childAuditValues(child, ["ot", "speech"], [{ therapyId: "ot", userId: "t-2" }]),
    {
      code: "ECDC-2027-014",
      name: "Aarav Sharma",
      dateOfBirth: "2022-05-01",
      enrolledOn: "2027-01-04",
      status: "ACTIVE",
      retained: true,
      specialistId: "spec-1",
      branchId: "branch-1",
      therapies: "ot,speech",
      therapists: "ot:t-2",
    },
  );
});

test("reordering therapies or therapists is not recorded as a change", () => {
  const a = childAuditValues(child, ["ot", "speech"], [{ therapyId: "ot", userId: "t-1" }, { therapyId: "speech", userId: "t-2" }]);
  const b = childAuditValues(child, ["speech", "ot"], [{ therapyId: "speech", userId: "t-2" }, { therapyId: "ot", userId: "t-1" }]);
  assert.deepEqual(a, b);
});

test("a child with no therapies or therapists has empty lists", () => {
  const values = childAuditValues(child, [], []);
  assert.equal(values.therapies, "");
  assert.equal(values.therapists, "");
});
