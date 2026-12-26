import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BRANCHES, branchFilterValue, reviewBranchChoice, type BranchChoice } from "./branch.ts";

const attapur: BranchChoice = { id: "att", name: "Attapur", active: true };
const shamshabad: BranchChoice = { id: "sham", name: "Shamshabad", active: true };
const closed: BranchChoice = { id: "old", name: "Old Office", active: false };
const branches = [attapur, shamshabad, closed];

test("an active branch is accepted and returned", () => {
  assert.deepEqual(reviewBranchChoice(" sham ", branches, "att"), { error: "", branchId: "sham" });
});

test("a missing branch is refused with an instruction", () => {
  assert.equal(
    reviewBranchChoice("", branches, "").error,
    "Choose the branch the child belongs to.",
  );
});

test("an id that is not a branch is refused", () => {
  assert.equal(reviewBranchChoice("made-up", branches, "").error, "Choose a branch from the list.");
});

test("a deactivated branch cannot be newly chosen", () => {
  assert.equal(
    reviewBranchChoice("old", branches, "att").error,
    "Old Office is deactivated. Choose an active branch.",
  );
});

test("a child's current branch is kept even when it has been deactivated", () => {
  assert.deepEqual(reviewBranchChoice("old", branches, "old"), { error: "", branchId: "old" });
});

test("the branch filter keeps a known branch id", () => {
  assert.equal(branchFilterValue("sham", ["att", "sham", "old"]), "sham");
});

test("the branch filter treats an unknown or empty value as all branches", () => {
  assert.equal(branchFilterValue("made-up", ["att", "sham"]), ALL_BRANCHES);
  assert.equal(branchFilterValue("", ["att", "sham"]), ALL_BRANCHES);
  assert.equal(branchFilterValue(undefined, ["att", "sham"]), ALL_BRANCHES);
  assert.equal(branchFilterValue("ALL", ["att", "sham"]), ALL_BRANCHES);
});
