import assert from "node:assert/strict";
import test from "node:test";
import { reviewSettings } from "./settings.ts";

const names = new Map([
  ["ot", "Occupational therapy"],
  ["speech", "Speech therapy"],
]);

const people = new Map([
  ["a", { name: "S. Iyer", active: true, branchId: "att", therapyIds: ["ot"] }],
  ["b", { name: "M. Das", active: true, branchId: "att", therapyIds: ["speech"] }],
  ["far", { name: "Far Away", active: true, branchId: "sham", therapyIds: ["ot"] }],
  ["gone", { name: "Left Staff", active: false, branchId: "att", therapyIds: ["ot"] }],
  ["unqualified", { name: "No Skill", active: true, branchId: "att", therapyIds: [] }],
]);

function review(overrides: Partial<Parameters<typeof reviewSettings>[0]> = {}) {
  return reviewSettings({
    specialistId: "spec",
    specialistIds: ["spec"],
    pairings: [],
    childBranchId: "att",
    enrolledTherapyIds: ["ot", "speech"],
    savedPairings: [],
    therapyNames: names,
    people,
    ...overrides,
  });
}

test("one therapist for each enrolled service is saved as chosen", () => {
  const result = review({
    pairings: [
      { therapyId: "ot", userId: "a" },
      { therapyId: "speech", userId: "b" },
    ],
  });
  assert.equal(result.error, "");
  assert.deepEqual(result.pairings, [
    { therapyId: "ot", userId: "a" },
    { therapyId: "speech", userId: "b" },
  ]);
});

test("no therapist yet is allowed: the initial plan is what requires one for every service", () => {
  assert.deepEqual(review({ pairings: [] }), { error: "", pairings: [] });
});

test("the same pairing sent twice is kept once", () => {
  const result = review({ pairings: [{ therapyId: "ot", userId: "a" }, { therapyId: "ot", userId: "a" }] });
  assert.equal(result.error, "");
  assert.deepEqual(result.pairings, [{ therapyId: "ot", userId: "a" }]);
});

test("two different therapists for one service is refused, with the service named", () => {
  const result = review({ pairings: [{ therapyId: "ot", userId: "a" }, { therapyId: "ot", userId: "far" }] });
  assert.equal(result.error, "Choose one therapist for Occupational therapy.");
  assert.deepEqual(result.pairings, []);
});

test("the lead specialist must be an active specialist, or the one already set", () => {
  assert.equal(review({ specialistId: "someone", specialistIds: ["spec"] }).error, "Choose an active child specialist.");
  assert.equal(review({ specialistId: "old", specialistIds: ["spec", "old"] }).error, "");
});

test("a therapist must work in the child's branch and be qualified for the service", () => {
  assert.match(review({ pairings: [{ therapyId: "ot", userId: "far" }] }).error, /another branch/);
  assert.match(review({ pairings: [{ therapyId: "ot", userId: "unqualified" }] }).error, /not qualified/);
});

test("a deactivated therapist cannot be newly chosen, but one already paired is kept", () => {
  assert.match(review({ pairings: [{ therapyId: "ot", userId: "gone" }] }).error, /deactivated/);
  const kept = review({
    pairings: [{ therapyId: "ot", userId: "gone" }],
    savedPairings: [{ therapyId: "ot", userId: "gone" }],
  });
  assert.equal(kept.error, "");
});

test("a therapist cannot be chosen for a service the child is not enrolled for", () => {
  const result = review({ pairings: [{ therapyId: "ot", userId: "a" }], enrolledTherapyIds: ["speech"] });
  assert.match(result.error, /not enrolled/);
});
