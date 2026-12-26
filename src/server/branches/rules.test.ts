import assert from "node:assert/strict";
import test from "node:test";
import {
  BRANCH_NAME_MAX,
  branchNameKey,
  describeUsage,
  normalizeBranchName,
  reviewBranchName,
  reviewDeactivation,
  branchRowState,
  reviewDeletion,
  type BranchSummary,
} from "./rules.ts";

const attapur: BranchSummary = { id: "a", name: "Attapur", active: true };
const shamshabad: BranchSummary = { id: "s", name: "Shamshabad", active: true };
const closed: BranchSummary = { id: "c", name: "Old Town", active: false };

test("names are trimmed and inner spacing is collapsed", () => {
  assert.equal(normalizeBranchName("  New   Branch  "), "New Branch");
  assert.equal(normalizeBranchName("a\t\nb"), "a b");
});

test("names compare ignoring case and spacing, like the database index", () => {
  assert.equal(branchNameKey("  ATTAPUR "), branchNameKey("attapur"));
  assert.equal(branchNameKey("Old  Town"), branchNameKey("old town"));
  assert.notEqual(branchNameKey("Attapur"), branchNameKey("Attapur 2"));
});

test("a valid new name is accepted in cleaned form", () => {
  const result = reviewBranchName("  Gachibowli ", [attapur, shamshabad]);
  assert.deepEqual(result, { error: "", name: "Gachibowli" });
});

test("a blank name is rejected", () => {
  assert.match(reviewBranchName("", []).error, /Enter a branch name/);
  assert.match(reviewBranchName("   \t ", []).error, /Enter a branch name/);
});

test("a name is limited in length, and exactly the limit is allowed", () => {
  assert.equal(reviewBranchName("x".repeat(BRANCH_NAME_MAX), []).error, "");
  assert.match(reviewBranchName("x".repeat(BRANCH_NAME_MAX + 1), []).error, /60 characters/);
});

test("length is measured after cleaning, so padding cannot push a name over the limit", () => {
  const padded = `   ${"x".repeat(BRANCH_NAME_MAX)}   `;
  assert.equal(reviewBranchName(padded, []).error, "");
});

test("a name that matches another branch is rejected whatever its case or spacing", () => {
  for (const attempt of ["Attapur", "attapur", "ATTAPUR", "  attapur  "]) {
    const result = reviewBranchName(attempt, [attapur, shamshabad]);
    assert.match(result.error, /"Attapur" already exists/, attempt);
  }
});

test("a name that matches a deactivated branch is also rejected", () => {
  assert.match(reviewBranchName("old town", [attapur, closed]).error, /already exists/);
});

test("a branch can keep its own name or change only its capitalisation when renamed", () => {
  assert.equal(reviewBranchName("Attapur", [attapur, shamshabad], "a").error, "");
  assert.equal(reviewBranchName("ATTAPUR", [attapur, shamshabad], "a").error, "");
});

test("renaming to another branch's name is still rejected", () => {
  assert.match(reviewBranchName("Shamshabad", [attapur, shamshabad], "a").error, /already exists/);
});

test("the first of several active branches can be deactivated", () => {
  assert.equal(reviewDeactivation(attapur, [attapur, shamshabad]).error, "");
});

test("the last active branch cannot be deactivated", () => {
  assert.match(reviewDeactivation(attapur, [attapur]).error, /at least one active branch/);
  assert.match(reviewDeactivation(attapur, [attapur, closed]).error, /at least one active branch/);
});

test("deactivating an already inactive branch is allowed and changes nothing", () => {
  assert.equal(reviewDeactivation(closed, [attapur, closed]).error, "");
  assert.equal(reviewDeactivation(closed, [closed]).error, "");
});

test("an unused branch can be deleted while another stays active", () => {
  assert.equal(reviewDeletion(attapur, [attapur, shamshabad], 0).error, "");
  assert.equal(reviewDeletion(closed, [attapur, closed], 0).error, "");
});

test("a branch that children belong to cannot be deleted, and the message says to deactivate", () => {
  const one = reviewDeletion(shamshabad, [attapur, shamshabad], 1);
  assert.match(one.error, /1 child belongs to Shamshabad/);
  assert.match(one.error, /Deactivate the branch instead/);

  const many = reviewDeletion(shamshabad, [attapur, shamshabad], 12);
  assert.match(many.error, /12 children belong to Shamshabad/);
});

test("being in use takes priority: an inactive branch with children still cannot be deleted", () => {
  assert.match(reviewDeletion(closed, [attapur, closed], 3).error, /3 children belong/);
});

test("the only active branch cannot be deleted even with no children", () => {
  assert.match(reviewDeletion(attapur, [attapur], 0).error, /at least one active branch/);
  assert.match(reviewDeletion(attapur, [attapur, closed], 0).error, /at least one active branch/);
});

test("usage is described in plain words", () => {
  assert.equal(describeUsage(0), "0 children");
  assert.equal(describeUsage(1), "1 child");
  assert.equal(describeUsage(2), "2 children");
});

test("the only active branch shows Deactivate disabled and Delete disabled, with a reason", () => {
  const state = branchRowState(attapur, [attapur, closed], 0);
  assert.equal(state.toggleLabel, "Deactivate");
  assert.equal(state.canToggle, false);
  assert.match(state.toggleReason, /at least one active branch/);
  assert.equal(state.canDelete, false);
  assert.match(state.deleteReason, /at least one active branch/);
});

test("an active branch with children can be deactivated but not deleted, and says why", () => {
  const state = branchRowState(attapur, [attapur, shamshabad], 2);
  assert.equal(state.toggleLabel, "Deactivate");
  assert.equal(state.canToggle, true);
  assert.equal(state.toggleReason, "");
  assert.equal(state.canDelete, false);
  assert.match(state.deleteReason, /2 children belong to Attapur/);
});

test("an inactive unused branch can be activated and deleted", () => {
  const state = branchRowState(closed, [attapur, closed], 0);
  assert.equal(state.toggleLabel, "Activate");
  assert.equal(state.canToggle, true);
  assert.equal(state.canDelete, true);
  assert.equal(state.deleteReason, "");
});

test("an inactive branch with children can be activated but not deleted", () => {
  const state = branchRowState(closed, [attapur, closed], 1);
  assert.equal(state.toggleLabel, "Activate");
  assert.equal(state.canToggle, true);
  assert.equal(state.canDelete, false);
});

test("the row state never allows a deactivation the server would refuse", () => {
  // Whatever the data, the button and the server rule must agree.
  const cases: [BranchSummary, BranchSummary[], number][] = [
    [attapur, [attapur], 0],
    [attapur, [attapur, shamshabad], 0],
    [attapur, [attapur, closed], 0],
    [shamshabad, [shamshabad, attapur], 5],
  ];
  for (const [target, all, children] of cases) {
    const state = branchRowState(target, all, children);
    const serverSaysNo = reviewDeactivation(target, all).error !== "";
    assert.equal(state.canToggle, !serverSaysNo, `${target.name} with ${all.length} branches`);
  }
});
