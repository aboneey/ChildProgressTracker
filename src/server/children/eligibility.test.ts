import assert from "node:assert/strict";
import test from "node:test";
import {
  assignedUserIds,
  pairingKey,
  reviewEnrollments,
  reviewPairings,
  therapistsForTherapy,
  unpairedUserIds,
  type TherapistPerson,
  type TherapyChoice,
} from "./eligibility.ts";

const physio: TherapyChoice = { id: "pt", name: "Physiotherapy", active: true, isOther: false };
const speech: TherapyChoice = { id: "sp", name: "Speech therapy", active: true, isOther: false };
const retired: TherapyChoice = { id: "old", name: "Hydrotherapy", active: false, isOther: false };
const others: TherapyChoice = { id: "other", name: "Others / specify", active: true, isOther: true };
const therapies = [physio, speech, retired, others];
const therapyNames = new Map(therapies.map((therapy) => [therapy.id, therapy.name]));

const people = new Map<string, TherapistPerson>([
  ["asha", { name: "Asha Rao", active: true, branchId: "att", therapyIds: ["pt"] }],
  ["meera", { name: "Meera Iyer", active: true, branchId: "att", therapyIds: ["sp"] }],
  ["dual", { name: "Dual Role", active: true, branchId: "att", therapyIds: ["pt", "sp"] }],
  ["ravi", { name: "Ravi Kumar", active: true, branchId: "att", therapyIds: [] }],
  ["gone", { name: "Gone Away", active: false, branchId: "att", therapyIds: ["pt"] }],
  ["shamshabad-pt", { name: "Sham Physio", active: true, branchId: "sham", therapyIds: ["pt"] }],
]);

function pairCheck(
  pairings: { therapyId: string; userId: string }[],
  enrolledTherapyIds: string[],
  savedPairings: { therapyId: string; userId: string }[] = [],
) {
  return reviewPairings({ pairings, childBranchId: "att", enrolledTherapyIds, savedPairings, therapyNames, people });
}

test("a therapist in another branch cannot be newly assigned to the child, and the message says why", () => {
  assert.equal(
    pairCheck([{ therapyId: "pt", userId: "shamshabad-pt" }], ["pt"]).error,
    "Sham Physio works in another branch, so cannot be assigned to this child.",
  );
});

test("a therapist from another branch who is already assigned is kept, so a change never removes them silently", () => {
  const saved = [{ therapyId: "pt", userId: "shamshabad-pt" }];
  assert.equal(pairCheck([{ therapyId: "pt", userId: "shamshabad-pt" }], ["pt"], saved).error, "");
});

// ---- therapies a child is enrolled for ----

test("chosen therapies are accepted, duplicates and blanks dropped", () => {
  assert.deepEqual(reviewEnrollments(["pt", "pt", "", "sp"], therapies, []), {
    error: "",
    therapyIds: ["pt", "sp"],
  });
});

test("no therapy chosen is accepted, so an enrolment can be cleared", () => {
  assert.deepEqual(reviewEnrollments([], therapies, ["pt"]), { error: "", therapyIds: [] });
});

test("an unknown therapy id is refused", () => {
  assert.deepEqual(reviewEnrollments(["made-up"], therapies, []), {
    error: "Choose therapies from the list.",
    therapyIds: [],
  });
});

test("the Others row is not offered, so choosing it is refused like any unknown id", () => {
  assert.equal(reviewEnrollments(["other"], therapies, []).error, "Choose therapies from the list.");
});

test("a deactivated therapy cannot be newly chosen", () => {
  assert.equal(
    reviewEnrollments(["old"], therapies, []).error,
    "Hydrotherapy is deactivated. Choose other therapies.",
  );
});

test("a deactivated therapy the child is already enrolled for is kept, so it can be removed", () => {
  assert.deepEqual(reviewEnrollments(["old", "pt"], therapies, ["old"]), {
    error: "",
    therapyIds: ["old", "pt"],
  });
});

// ---- therapist for each therapy ----

test("a qualified active therapist can be paired with an enrolled therapy", () => {
  assert.deepEqual(pairCheck([{ therapyId: "pt", userId: "asha" }], ["pt"]), {
    error: "",
    pairings: [{ therapyId: "pt", userId: "asha" }],
  });
});

test("one therapist can cover two of the child's therapies", () => {
  const result = pairCheck(
    [
      { therapyId: "pt", userId: "dual" },
      { therapyId: "sp", userId: "dual" },
    ],
    ["pt", "sp"],
  );
  assert.equal(result.error, "");
  assert.equal(result.pairings.length, 2);
});

test("the same pairing sent twice is stored once", () => {
  const result = pairCheck(
    [
      { therapyId: "pt", userId: "asha" },
      { therapyId: "pt", userId: "asha" },
    ],
    ["pt"],
  );
  assert.equal(result.pairings.length, 1);
});

test("a therapist cannot be paired with a therapy the child is not enrolled for", () => {
  assert.equal(
    pairCheck([{ therapyId: "sp", userId: "meera" }], ["pt"]).error,
    "A therapist was chosen for Speech therapy, but the child is not enrolled for it. Untick it or remove its therapist.",
  );
});

test("a therapist who is not qualified for the therapy is refused, and the message names both", () => {
  assert.equal(
    pairCheck([{ therapyId: "pt", userId: "meera" }], ["pt"]).error,
    "Meera Iyer is not qualified for Physiotherapy.",
  );
});

test("a therapist with no qualifications at all is refused", () => {
  assert.equal(
    pairCheck([{ therapyId: "pt", userId: "ravi" }], ["pt"]).error,
    "Ravi Kumar is not qualified for Physiotherapy.",
  );
});

test("a deactivated therapist cannot be newly paired", () => {
  assert.equal(
    pairCheck([{ therapyId: "pt", userId: "gone" }], ["pt"]).error,
    "Gone Away is deactivated. Choose another therapist.",
  );
});

test("an existing pairing is kept even if the therapist is now unqualified or deactivated", () => {
  const saved = [{ therapyId: "pt", userId: "meera" }];
  assert.deepEqual(pairCheck([{ therapyId: "pt", userId: "meera" }], ["pt"], saved), {
    error: "",
    pairings: [{ therapyId: "pt", userId: "meera" }],
  });
  const deactivated = [{ therapyId: "pt", userId: "gone" }];
  assert.equal(pairCheck([{ therapyId: "pt", userId: "gone" }], ["pt"], deactivated).error, "");
});

test("a therapist missing from the center accounts is refused", () => {
  assert.equal(
    pairCheck([{ therapyId: "pt", userId: "ghost" }], ["pt"]).error,
    "Choose therapists from the center accounts.",
  );
});

test("no pairings is accepted, which leaves the child with no therapist yet", () => {
  assert.deepEqual(pairCheck([], ["pt"]), { error: "", pairings: [] });
});

test("the pairing key separates a therapy and a therapist unambiguously", () => {
  assert.notEqual(
    pairingKey({ therapyId: "a", userId: "b|c" }),
    pairingKey({ therapyId: "a|b", userId: "c" }),
  );
});

// ---- what the form offers beside each therapy ----

test("beside a therapy, the form offers therapists qualified for it, and marks any who are not", () => {
  const list = [
    { id: "asha", therapyIds: ["pt"] },
    { id: "meera", therapyIds: ["sp"] },
    { id: "dual", therapyIds: ["pt", "sp"] },
  ];
  assert.deepEqual(
    therapistsForTherapy(list, "pt", []).map((person) => [person.id, person.qualified]),
    [
      ["asha", true],
      ["dual", true],
    ],
  );
});

test("a therapist already paired with a therapy stays offered there, even if no longer qualified", () => {
  const list = [{ id: "meera", therapyIds: ["sp"] }];
  assert.deepEqual(
    therapistsForTherapy(list, "pt", ["meera"]).map((person) => [person.id, person.qualified]),
    [["meera", false]],
  );
});

test("a therapist qualified only for another therapy is not offered beside this one", () => {
  const list = [{ id: "meera", therapyIds: ["sp"] }];
  assert.deepEqual(therapistsForTherapy(list, "pt", []), []);
});

// ---- access is derived from the pairings ----

test("the people who work with the child are the distinct therapists across all pairings", () => {
  assert.deepEqual(
    assignedUserIds([
      { therapyId: "pt", userId: "dual" },
      { therapyId: "sp", userId: "dual" },
      { therapyId: "sp", userId: "meera" },
    ]),
    ["dual", "meera"],
  );
  assert.deepEqual(assignedUserIds([]), []);
});

test("a therapist attached to a child but paired with no therapy is reported as unpaired", () => {
  assert.deepEqual(unpairedUserIds(["asha", "meera"], [{ therapyId: "pt", userId: "asha" }]), ["meera"]);
  assert.deepEqual(unpairedUserIds(["asha"], [{ therapyId: "pt", userId: "asha" }]), []);
});
