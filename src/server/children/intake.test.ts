import assert from "node:assert/strict";
import test from "node:test";
import { normalizeContact, reviewIntake, type IntakeCatalogue, type IntakeDraft } from "./intake.ts";

const today = "2026-12-26";

const catalogue: IntakeCatalogue = {
  branches: [
    { id: "att", name: "Attapur", active: true },
    { id: "old", name: "Old branch", active: false },
  ],
  diagnoses: [
    { id: "asd", active: true, isOther: false },
    { id: "retired", active: false, isOther: false },
    { id: "others", active: true, isOther: true },
  ],
  therapies: [
    { id: "ot", name: "Occupational therapy", active: true, isOther: false },
    { id: "ss", name: "Special school", active: false, isOther: false },
  ],
  specialistIds: ["spec"],
  current: { branchId: "", diagnosisIds: [], therapyIds: [] },
};

// The smallest draft the database accepts: no parents, number, diagnosis or service.
function draft(overrides: Partial<IntakeDraft> = {}): IntakeDraft {
  return {
    code: "ecdc-2026-014",
    name: "  Aarav   Sharma ",
    dateOfBirth: "2022-05-01",
    enrolledOn: "2026-12-01",
    status: "ACTIVE",
    retained: true,
    specialistId: "spec",
    branchId: "att",
    fatherName: "",
    motherName: "",
    contactNumber: "",
    address: "",
    udidNumber: "",
    diagnosisIds: [],
    otherDiagnosisText: "",
    therapyIds: [],
    otherServiceChosen: false,
    otherServiceText: "",
    ...overrides,
  };
}

const complete = {
  fatherName: "Ravi Sharma",
  contactNumber: "98765 43210",
  diagnosisIds: ["asd"],
  therapyIds: ["ot"],
};

test("a draft needs only what the database requires, and stays a draft", () => {
  const review = reviewIntake(draft(), "draft", today, catalogue);
  assert.equal(review.error, "");
  assert.equal(review.value.intakeStatus, "DRAFT");
  assert.equal(review.value.name, "Aarav Sharma");
  assert.equal(review.value.code, "ECDC-2026-014");
  assert.equal(review.value.fatherName, null);
  assert.equal(review.value.contactNumber, null);
});

test("a complete record with the parent, number, diagnosis and service is COMPLETE", () => {
  const review = reviewIntake(draft(complete), "complete", today, catalogue);
  assert.equal(review.error, "");
  assert.equal(review.value.intakeStatus, "COMPLETE");
  assert.equal(review.value.contactNumber, "9876543210");
  assert.deepEqual(review.value.diagnosisIds, ["asd"]);
  assert.deepEqual(review.value.therapyIds, ["ot"]);
});

test("a complete record is refused for each missing piece, with a message that names it", () => {
  const cases: [Partial<IntakeDraft>, RegExp][] = [
    [{ ...complete, fatherName: "" }, /at least one parent or guardian name/],
    [{ ...complete, contactNumber: "" }, /mobile number for the parent/],
    [{ ...complete, diagnosisIds: [] }, /at least one diagnosis/],
    [{ ...complete, therapyIds: [] }, /at least one enrolled service/],
  ];
  for (const [overrides, message] of cases) {
    const review = reviewIntake(draft(overrides), "complete", today, catalogue);
    assert.match(review.error, message);
  }
});

test("a draft can be saved with a service described under Others, instead of a listed service", () => {
  const review = reviewIntake(
    draft({ ...complete, therapyIds: [], otherServiceChosen: true, otherServiceText: "Hydrotherapy at home" }),
    "complete",
    today,
    catalogue,
  );
  assert.equal(review.error, "");
  assert.equal(review.value.otherServiceText, "Hydrotherapy at home");
});

test("the service text is kept only with Others / specify ticked, and text without the tick is refused", () => {
  const unticked = reviewIntake(draft({ therapyIds: ["ot"] }), "draft", today, catalogue);
  assert.equal(unticked.value.otherServiceText, null);
  const typedWithoutTick = reviewIntake(draft({ therapyIds: ["ot"], otherServiceText: "Hydro" }), "draft", today, catalogue);
  assert.match(typedWithoutTick.error, /Tick Others \/ specify before writing a service/);
  const ticked = reviewIntake(draft({ therapyIds: ["ot"], otherServiceChosen: true, otherServiceText: "Hydro" }), "draft", today, catalogue);
  assert.equal(ticked.value.otherServiceText, "Hydro");
});

test("a ticked Others with no text is kept as empty, so the tick survives a save, and must be described to complete", () => {
  const draftSave = reviewIntake(draft({ therapyIds: ["ot"], otherServiceChosen: true }), "draft", today, catalogue);
  assert.equal(draftSave.error, "");
  assert.equal(draftSave.value.otherServiceText, "");
  const completed = reviewIntake(
    draft({ fatherName: "Ravi", contactNumber: "9876543210", diagnosisIds: ["asd"], therapyIds: ["ot"], otherServiceChosen: true }),
    "complete",
    today,
    catalogue,
  );
  assert.match(completed.error, /Describe the service under Others/);
});

test("the diagnosis text is kept only with Others ticked, and an empty Others is kept as empty", () => {
  const others = reviewIntake(draft({ diagnosisIds: ["others"] }), "draft", today, catalogue);
  assert.equal(others.value.otherDiagnosisText, "");
  const notTicked = reviewIntake(draft({ diagnosisIds: ["asd"] }), "draft", today, catalogue);
  assert.equal(notTicked.value.otherDiagnosisText, null);
});

test("a complete record with only a described Others service, and no listed service, is COMPLETE", () => {
  const review = reviewIntake(
    draft({ fatherName: "Ravi", contactNumber: "9876543210", diagnosisIds: ["asd"], therapyIds: [], otherServiceChosen: true, otherServiceText: "Hydro" }),
    "complete",
    today,
    catalogue,
  );
  assert.equal(review.error, "");
  assert.equal(review.value.intakeStatus, "COMPLETE");
});

test("a mobile number is ten digits starting 6 to 9, with an optional +91 and spaces or dashes", () => {
  assert.equal(normalizeContact("98765 43210"), "9876543210");
  assert.equal(normalizeContact("+91-98765-43210"), "9876543210");
  assert.equal(normalizeContact("+91 98765 43210"), "9876543210");
  assert.equal(normalizeContact("12345 67890"), null);
  assert.equal(normalizeContact("987654321"), null);
  assert.equal(normalizeContact("+1 9876543210"), null);
});

test("a mobile number that is given but not valid is refused, even in a draft", () => {
  const review = reviewIntake(draft({ contactNumber: "12345" }), "draft", today, catalogue);
  assert.match(review.error, /10-digit mobile number/);
});

test("a name that is too long is refused", () => {
  const review = reviewIntake(draft({ ...complete, fatherName: "A".repeat(81) }), "complete", today, catalogue);
  assert.match(review.error, /80 characters or fewer/);
});

test("the Others text is kept only with Others ticked, and is required for a complete record", () => {
  const withoutOthers = reviewIntake(draft({ diagnosisIds: ["asd"], otherDiagnosisText: "Rare syndrome" }), "draft", today, catalogue);
  assert.match(withoutOthers.error, /Tick Others \/ specify/);

  const ticked = reviewIntake(draft({ diagnosisIds: ["others"], otherDiagnosisText: "" }), "draft", today, catalogue);
  assert.equal(ticked.error, "", "a draft may leave the text for later");
  const completed = reviewIntake(
    draft({ ...complete, diagnosisIds: ["others"], otherDiagnosisText: "" }),
    "complete",
    today,
    catalogue,
  );
  assert.match(completed.error, /Describe the diagnosis under Others/);
});

test("a diagnosis that has been deactivated is kept only where the child already has it", () => {
  assert.match(reviewIntake(draft({ diagnosisIds: ["retired"] }), "draft", today, catalogue).error, /deactivated/);
  const kept = reviewIntake(draft({ diagnosisIds: ["retired"] }), "draft", today, {
    ...catalogue,
    current: { ...catalogue.current, diagnosisIds: ["retired"] },
  });
  assert.equal(kept.error, "");
});

test("a diagnosis or service that is not in the list is refused", () => {
  assert.match(reviewIntake(draft({ diagnosisIds: ["made-up"] }), "draft", today, catalogue).error, /from the list/);
  assert.match(reviewIntake(draft({ therapyIds: ["made-up"] }), "draft", today, catalogue).error, /from the list/);
});

test("the specialist must be an active one, and the branch an active one unless the child already has it", () => {
  assert.match(reviewIntake(draft({ specialistId: "someone-else" }), "draft", today, catalogue).error, /active child specialist/);
  assert.match(reviewIntake(draft({ branchId: "old" }), "draft", today, catalogue).error, /deactivated/);
  const kept = reviewIntake(draft({ branchId: "old" }), "draft", today, {
    ...catalogue,
    current: { ...catalogue.current, branchId: "old" },
  });
  assert.equal(kept.error, "");
});

test("an admission date in the future is allowed up to the end of next year (decision D6)", () => {
  assert.equal(reviewIntake(draft({ enrolledOn: "2027-01-04" }), "draft", today, catalogue).error, "");
  assert.match(reviewIntake(draft({ enrolledOn: "2028-01-04" }), "draft", today, catalogue).error, /end of next year/);
});

test("an admission date before the date of birth is still refused", () => {
  assert.match(reviewIntake(draft({ enrolledOn: "2021-01-01" }), "draft", today, catalogue).error, /before the date of birth/);
});

test("a UDID is stored in capitals without spaces, and a layout problem is a warning, never an error", () => {
  const review = reviewIntake(draft({ udidNumber: "ts 141022022004819" }), "draft", today, catalogue);
  assert.equal(review.error, "");
  assert.equal(review.value.udidNumber, "TS141022022004819");
  assert.equal(review.warnings.length, 1);
});

test("a UDID with the right layout and a matching birth year gives no warning", () => {
  const review = reviewIntake(draft({ udidNumber: "MH0410220220123456" }), "draft", today, catalogue);
  assert.equal(review.error, "");
  assert.deepEqual(review.warnings, []);
});

test("optional text left blank is stored as empty, not as an empty string", () => {
  const review = reviewIntake(draft({ address: "   ", udidNumber: "  " }), "draft", today, catalogue);
  assert.equal(review.value.address, null);
  assert.equal(review.value.udidNumber, null);
  assert.deepEqual(review.warnings, []);
});
