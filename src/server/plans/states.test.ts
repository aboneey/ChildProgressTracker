import assert from "node:assert/strict";
import test from "node:test";
import { directoryAction, directoryKpis, directoryState, reviewPlanEditable, reviewPlanTransition } from "./states.ts";

const state = (childActive: boolean, currentPlan: "DRAFT" | "ACTIVE" | "PAUSED" | null, previousPlan: "DRAFT" | "ACTIVE" | "PAUSED" | null = null) =>
  directoryState({ childActive, currentPlan, previousPlan });

test("an inactive child is shown as inactive whatever their plan", () => {
  assert.equal(state(false, "ACTIVE"), "inactive");
  assert.equal(state(false, null, "ACTIVE"), "inactive");
});

test("the current month's plan decides the state", () => {
  assert.equal(state(true, "DRAFT"), "draft");
  assert.equal(state(true, "ACTIVE"), "active");
  assert.equal(state(true, "PAUSED"), "paused");
});

test("no plan this month, after an approved or paused plan last month, is rollover due", () => {
  assert.equal(state(true, null, "ACTIVE"), "rollover-due");
  assert.equal(state(true, null, "PAUSED"), "rollover-due");
});

test("no plan this month and none approved last month is simply 'none'; a draft last month does not roll over", () => {
  assert.equal(state(true, null, null), "none");
  assert.equal(state(true, null, "DRAFT"), "none");
});

test("each state has the action the mockup shows", () => {
  assert.equal(directoryAction("inactive"), "view-profile");
  assert.equal(directoryAction("draft"), "setup-plan");
  assert.equal(directoryAction("none"), "setup-plan");
  assert.equal(directoryAction("active"), "open-plan");
  assert.equal(directoryAction("paused"), "open-plan");
  assert.equal(directoryAction("rollover-due"), "review");
});

test("the four KPI cards count the states as defined in the plan (D10)", () => {
  const states = ["active", "active", "draft", "rollover-due", "inactive", "none", "paused"] as const;
  assert.deepEqual(directoryKpis(states), {
    totalActive: 6,
    activePlans: 2,
    drafts: 1,
    rolloverDue: 1,
  });
});

test("a plan is approved only when every session has a therapist", () => {
  assert.deepEqual(reviewPlanTransition("DRAFT", "approve", 0), { error: "", next: "ACTIVE" });
  assert.equal(
    reviewPlanTransition("DRAFT", "approve", 1).error,
    "1 session has no therapist yet. Choose a therapist for every session before approving.",
  );
  assert.equal(
    reviewPlanTransition("DRAFT", "approve", 3).error,
    "3 sessions have no therapist yet. Choose a therapist for every session before approving.",
  );
});

test("an approved plan cannot be approved again, and a paused one is resumed, not approved", () => {
  assert.equal(reviewPlanTransition("ACTIVE", "approve", 0).error, "This plan is already approved.");
  assert.equal(
    reviewPlanTransition("PAUSED", "approve", 0).error,
    "This plan is paused. Resume it instead of approving it again.",
  );
});

test("only an approved plan can be paused, and only a paused plan can be resumed", () => {
  assert.deepEqual(reviewPlanTransition("ACTIVE", "pause", 0), { error: "", next: "PAUSED" });
  assert.equal(reviewPlanTransition("DRAFT", "pause", 0).error, "Only an approved plan can be paused.");
  assert.deepEqual(reviewPlanTransition("PAUSED", "resume", 0), { error: "", next: "ACTIVE" });
  assert.equal(reviewPlanTransition("ACTIVE", "resume", 0).error, "Only a paused plan can be resumed.");
});

test("only a draft plan can be changed; an approved or paused plan is locked", () => {
  assert.equal(reviewPlanEditable("DRAFT"), "");
  assert.equal(reviewPlanEditable("ACTIVE"), "This plan is approved and locked, so it cannot be changed.");
  assert.equal(reviewPlanEditable("PAUSED"), "This plan is approved and locked, so it cannot be changed.");
});
