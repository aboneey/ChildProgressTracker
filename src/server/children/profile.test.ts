import assert from "node:assert/strict";
import test from "node:test";
import { ageLabel, calendarDate, reviewChildDraft } from "./profile.ts";

const today = "2026-11-28";

function draft(overrides: Partial<Parameters<typeof reviewChildDraft>[0]> = {}) {
  return reviewChildDraft(
    {
      code: "cpt-14",
      name: "  Asha   Rao ",
      dateOfBirth: "2019-03-15",
      enrolledOn: "2024-06-01",
      status: "ACTIVE",
      retained: false,
      specialistId: "specialist",
      branchId: "attapur",
      therapyIds: ["pt", "pt", ""],
      ...overrides,
    },
    today,
  );
}

test("an admission can be dated in the future, up to the end of next year", () => {
  assert.equal(draft({ enrolledOn: "2026-12-31" }).error, "");
  assert.equal(draft({ enrolledOn: "2027-12-31" }).error, "");
  assert.match(draft({ enrolledOn: "2028-01-01" }).error, /end of next year/);
});

test("a child must belong to a branch, and the branch is stored with the profile", () => {
  assert.equal(draft({ branchId: "" }).error, "Choose the branch the child belongs to.");
  assert.equal(draft({ branchId: "  shamshabad " }).value.branchId, "shamshabad");
});

test("chosen therapies are stored once each, with blanks dropped", () => {
  assert.deepEqual(draft().value.therapyIds, ["pt"]);
});

test("a valid profile is stored in a stable form", () => {
  const result = draft();
  assert.equal(result.error, "");
  assert.equal(result.value.code, "CPT-14");
  assert.equal(result.value.name, "Asha Rao");

  assert.equal(result.value.retained, true);
});

test("an inactive child can be marked for later removal", () => {
  const result = draft({ status: "INACTIVE", retained: false });
  assert.equal(result.error, "");
  assert.equal(result.value.status, "INACTIVE");
  assert.equal(result.value.retained, false);
});

test("dates and the child ID are rejected when they are not usable", () => {
  assert.match(draft({ code: "A" }).error, /child ID/);
  assert.match(draft({ dateOfBirth: "2019-02-31" }).error, /date of birth/);
  assert.match(draft({ dateOfBirth: "2026-12-01" }).error, /future/);
  assert.match(draft({ enrolledOn: "2018-01-01" }).error, /before the date of birth/);
  assert.match(draft({ specialistId: "" }).error, /specialist/);
});

test("calendar dates follow the center timezone", () => {
  assert.equal(calendarDate(new Date("2026-11-28T20:00:00.000Z"), "Asia/Kolkata"), "2026-11-29");
  assert.equal(ageLabel("2019-03-15", "2026-11-28"), "7 years, 8 months");
});
