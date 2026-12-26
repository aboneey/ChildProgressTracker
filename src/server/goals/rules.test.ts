import assert from "node:assert/strict";
import test from "node:test";
import {
  GOAL_TITLE_MAX,
  goalKey,
  reviewGoalDelete,
  reviewGoalTherapy,
  reviewGoalTitle,
  usageLabel,
} from "./rules.ts";

const existing = [
  { id: "g1", title: "Head control", titleKey: "head control" },
  { id: "g2", title: "Walk alone", titleKey: "walk alone" },
];

test("two titles are the same goal when case, punctuation and spacing are ignored", () => {
  assert.equal(goalKey("Walk  alone."), "walk alone");
  assert.equal(goalKey("Walk alone"), goalKey("walk-alone"));
  assert.equal(goalKey("Following instructions - two step"), goalKey("following instructions two step"));
  assert.notEqual(goalKey("Walk alone"), goalKey("Walk with support"));
});

test("a new goal is cleaned and keyed", () => {
  assert.deepEqual(reviewGoalTitle("  Pincer   grasp ", existing), {
    error: "",
    title: "Pincer grasp",
    titleKey: "pincer grasp",
  });
});

test("a blank goal is refused", () => {
  assert.equal(reviewGoalTitle("   ", existing).error, "Enter the goal.");
});

test("a goal with no letters or numbers is refused", () => {
  assert.equal(reviewGoalTitle("--- ...", existing).error, "The goal needs at least one letter or number.");
});

test("a goal may be exactly the length limit, and not longer", () => {
  assert.equal(reviewGoalTitle("x".repeat(GOAL_TITLE_MAX), []).error, "");
  assert.match(reviewGoalTitle("x".repeat(GOAL_TITLE_MAX + 1), []).error, /200 characters/);
});

test("a repeat of an existing goal is refused, and the existing wording is named", () => {
  assert.equal(
    reviewGoalTitle("walk ALONE!", existing).error,
    'This therapy already has the goal "Walk alone".',
  );
});

test("a goal keeps its own wording when it is edited, so only other goals are checked", () => {
  assert.equal(reviewGoalTitle("Walk alone", existing, "g2").error, "");
  assert.match(reviewGoalTitle("Head control", existing, "g2").error, /already has the goal/);
});

test("only a therapy that takes goals can have them", () => {
  assert.equal(reviewGoalTherapy(true, "Physiotherapy"), "");
  assert.equal(reviewGoalTherapy(false, "Special school"), "Special school does not take goals.");
});

test("an unused goal can be deleted; a goal used by plans is refused with the count", () => {
  assert.equal(reviewGoalDelete(0), "");
  assert.equal(reviewGoalDelete(1), "This goal is in 1 plan session. Deactivate it instead.");
  assert.equal(reviewGoalDelete(4), "This goal is in 4 plan sessions. Deactivate it instead.");
});

test("usage is described in plain words", () => {
  assert.equal(usageLabel(0), "No plans");
  assert.equal(usageLabel(1), "1 plan session");
  assert.equal(usageLabel(3), "3 plan sessions");
});
