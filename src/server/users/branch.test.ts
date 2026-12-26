import assert from "node:assert/strict";
import test from "node:test";
import { reviewUserBranch, type BranchOption } from "./branch.ts";

const attapur: BranchOption = { id: "att", name: "Attapur", active: true };
const shamshabad: BranchOption = { id: "sham", name: "Shamshabad", active: true };
const closed: BranchOption = { id: "old", name: "Old Office", active: false };
const branches = [attapur, shamshabad, closed];

test("a therapist is stored with the branch chosen", () => {
  assert.deepEqual(reviewUserBranch("STAFF", " sham ", branches, null), { error: "", branchId: "sham" });
});

test("a therapist must choose a branch", () => {
  assert.equal(reviewUserBranch("STAFF", "", branches, null).error, "Choose the branch this therapist works in.");
});

test("a therapist cannot be given a branch that does not exist", () => {
  assert.equal(reviewUserBranch("STAFF", "made-up", branches, null).error, "Choose a branch from the list.");
});

test("a therapist cannot be moved to a deactivated branch, but keeps the one they have", () => {
  assert.equal(
    reviewUserBranch("STAFF", "old", branches, "att").error,
    "Old Office is deactivated. Choose an active branch.",
  );
  assert.deepEqual(reviewUserBranch("STAFF", "old", branches, "old"), { error: "", branchId: "old" });
});

test("specialists and administrators work across branches, so no branch is stored for them", () => {
  for (const role of ["SPECIALIST", "ADMIN"]) {
    assert.deepEqual(reviewUserBranch(role, "att", branches, null), { error: "", branchId: null }, role);
  }
});

test("changing a therapist to another role clears their branch, whatever was chosen", () => {
  assert.deepEqual(reviewUserBranch("SPECIALIST", "", branches, "att"), { error: "", branchId: null });
});
