import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_REASON,
  CODE_MAX,
  NAME_MAX,
  catalogueRowState,
  describeUsage,
  labelKey,
  reviewCode,
  reviewName,
} from "./rules.ts";

const rows = [
  { id: "asd", name: "ASD", code: "ASD" },
  { id: "cp", name: "CP", code: null },
];

test("names are trimmed, inner spacing is collapsed, and matching ignores case", () => {
  assert.equal(labelKey("  Motor   delay "), "motor delay");
  const result = reviewName("  Motor   delay ", { noun: "diagnosis", others: rows });
  assert.deepEqual(result, { error: "", name: "Motor delay" });
});

test("a blank name names the thing being added", () => {
  assert.equal(reviewName("   ", { noun: "therapy", others: [] }).error, "Enter a therapy name.");
});

test("a name is limited in length, and exactly the limit is allowed", () => {
  assert.equal(reviewName("x".repeat(NAME_MAX), { noun: "diagnosis", others: [] }).error, "");
  assert.match(
    reviewName("x".repeat(NAME_MAX + 1), { noun: "diagnosis", others: [] }).error,
    /80 characters/,
  );
});

test("a name already used, in any capitalisation, is refused and the existing one is named", () => {
  for (const attempt of ["asd", "Asd", "  ASD  "]) {
    const result = reviewName(attempt, { noun: "diagnosis", others: rows });
    assert.equal(result.error, 'A diagnosis named "ASD" already exists.', attempt);
  }
});

test("a row may keep its own name, including changing only its capitalisation", () => {
  assert.equal(reviewName("ASD", { noun: "diagnosis", others: rows, selfId: "asd" }).error, "");
  assert.equal(reviewName("Asd", { noun: "diagnosis", others: rows, selfId: "asd" }).error, "");
});

test("renaming to another row's name is still refused", () => {
  assert.match(
    reviewName("cp", { noun: "diagnosis", others: rows, selfId: "asd" }).error,
    /already exists/,
  );
});

test("a short form is optional, and blank means none", () => {
  assert.deepEqual(reviewCode("   ", { others: rows }), { error: "", code: null });
});

test("a short form may use letters, numbers, spaces, dots, slashes and hyphens", () => {
  for (const code of ["PT", "ADHD", "0-3 yrs", "A.D.L", "ATP/2024", "G-D-D"]) {
    assert.equal(reviewCode(code, { others: [] }).error, "", code);
  }
});

test("a short form with other characters or starting with a symbol is refused", () => {
  for (const code of ["A$D", "<b>", "-PT", ".x", "ASD;"]) {
    assert.match(reviewCode(code, { others: [] }).error, /Use letters/, code);
  }
});

test("a short form longer than the limit is refused and exactly the limit is allowed", () => {
  assert.equal(reviewCode("A".repeat(CODE_MAX), { others: [] }).error, "");
  assert.match(reviewCode("A".repeat(CODE_MAX + 1), { others: [] }).error, /20 characters/);
});

test("a short form already used by another row is refused, in any capitalisation", () => {
  const result = reviewCode("asd", { others: rows });
  assert.equal(result.error, 'The short form "ASD" is already used.');
});

test("a row may keep its own short form", () => {
  assert.equal(reviewCode("ASD", { others: rows, selfId: "asd" }).error, "");
});

test("usage is described for one child and for several", () => {
  assert.equal(describeUsage(0), "0 children");
  assert.equal(describeUsage(1), "1 child");
  assert.equal(describeUsage(4), "4 children");
});

test("an ordinary unused entry can be deactivated, activated and deleted", () => {
  const active = catalogueRowState({ isOther: false, active: true, inUse: 0, noun: "diagnosis" });
  assert.deepEqual(
    [active.canEdit, active.canToggle, active.toggleLabel, active.canDelete],
    [true, true, "Deactivate", true],
  );
  const inactive = catalogueRowState({ isOther: false, active: false, inUse: 0, noun: "diagnosis" });
  assert.equal(inactive.toggleLabel, "Activate");
  assert.equal(inactive.canToggle, true);
});

test("an entry in use can be edited and deactivated but not deleted, and the reason names the count", () => {
  const one = catalogueRowState({ isOther: false, active: true, inUse: 1, noun: "diagnosis" });
  assert.equal(one.canEdit, true);
  assert.equal(one.canToggle, true);
  assert.equal(one.canDelete, false);
  assert.equal(one.deleteReason, "1 child uses this diagnosis. Deactivate it instead.");

  const many = catalogueRowState({ isOther: false, active: true, inUse: 7, noun: "therapy" });
  assert.equal(many.deleteReason, "7 children use this therapy. Deactivate it instead.");
});

test("the built-in Others row can be neither edited, deactivated nor deleted", () => {
  const state = catalogueRowState({ isOther: true, active: true, inUse: 0, noun: "diagnosis" });
  assert.equal(state.canEdit, false);
  assert.equal(state.editReason, BUILT_IN_REASON);
  assert.equal(state.canToggle, false);
  assert.equal(state.toggleReason, BUILT_IN_REASON);
  assert.equal(state.canDelete, false);
  assert.equal(state.deleteReason, BUILT_IN_REASON);
});
