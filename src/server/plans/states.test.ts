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

test("a plan is activated only when every enrolled service has a therapist, and the message names the services", () => {
  assert.deepEqual(reviewPlanTransition("DRAFT", "approve", []), { error: "", next: "ACTIVE" });
  assert.equal(
    reviewPlanTransition("DRAFT", "approve", ["Physiotherapy"]).error,
    "Activation needs a therapist for every enrolled service. Not set: Physiotherapy. Choose a therapist for each one, save the draft, then activate.",
  );
  assert.match(
    reviewPlanTransition("DRAFT", "approve", ["Physiotherapy", "Behaviour Therapy"]).error,
    /Not set: Physiotherapy, Behaviour Therapy\./,
  );
});

test("an approved plan cannot be approved again, and a paused one is resumed, not approved", () => {
  assert.equal(reviewPlanTransition("ACTIVE", "approve", []).error, "This plan is already active.");
  assert.equal(
    reviewPlanTransition("PAUSED", "approve", []).error,
    "This plan is paused. Resume it instead of activating it again.",
  );
});

test("only an approved plan can be paused, and only a paused plan can be resumed", () => {
  assert.deepEqual(reviewPlanTransition("ACTIVE", "pause", []), { error: "", next: "PAUSED" });
  assert.equal(reviewPlanTransition("DRAFT", "pause", []).error, "Only an active plan can be paused.");
  assert.deepEqual(reviewPlanTransition("PAUSED", "resume", []), { error: "", next: "ACTIVE" });
  assert.equal(reviewPlanTransition("ACTIVE", "resume", []).error, "Only a paused plan can be resumed.");
});

test("only a draft plan can be changed; an approved or paused plan is locked", () => {
  assert.equal(reviewPlanEditable("DRAFT"), "");
  assert.equal(reviewPlanEditable("ACTIVE"), "This plan is approved and locked, so it cannot be changed.");
  assert.equal(reviewPlanEditable("PAUSED"), "This plan is approved and locked, so it cannot be changed.");
});

test("a locked month is shown as locked, can be opened, and accepts no change", () => {
  assert.equal(directoryState({ childActive: true, currentPlan: "LOCKED", previousPlan: null }), "locked");
  assert.equal(directoryState({ childActive: true, currentPlan: null, previousPlan: "LOCKED" }), "none");
  assert.equal(directoryAction("locked"), "open-plan");
  assert.match(reviewPlanEditable("LOCKED"), /locked/);
  for (const action of ["approve", "pause", "resume"] as const) {
    assert.deepEqual(reviewPlanTransition("LOCKED", action, []), {
      error: "This month is locked, so it can no longer be changed.",
      next: null,
    });
  }
});
