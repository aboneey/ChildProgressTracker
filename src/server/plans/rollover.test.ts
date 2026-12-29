import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_PROGRESS_THRESHOLDS } from "./progress.ts";
import {
  nextMonthGoals,
  nextStepSuggestions,
  reviewRollover,
  rolloverFingerprint,
  rolloverRows,
  rolloverTarget,
  sameGoal,
  type RolloverGoal,
} from "./rollover.ts";

const goal = (id: string, percent: number | null, extra: Partial<RolloverGoal> = {}): RolloverGoal => ({
  id,
  therapyId: "bt",
  goalId: `c-${id}`,
  title: id,
  baselinePercent: 20,
  percent,
  ...extra,
});
const rowsFor = (goals: RolloverGoal[], enrolled = ["bt"]) => rolloverRows(goals, DEFAULT_PROGRESS_THRESHOLDS, enrolled);
const item = (id: string, sortOrder: number, active = true, therapyId = "bt") => ({
  id: `c-${id}`,
  therapyId,
  title: id,
  active,
  sortOrder,
});

test("goals below 100% carry forward with the month's percent as the new baseline; 100% graduates", () => {
  const rows = rowsFor([goal("a", 60), goal("b", 100), goal("c", 0)]);
  assert.deepEqual(rows.map((row) => row.outcome), ["carry", "graduate", "carry"]);
  assert.deepEqual(rows.map((row) => row.nextBaseline), [60, 100, 0]);
});

test("a goal that was never reported is not treated as 0%: it keeps the baseline it had", () => {
  const [row] = rowsFor([goal("a", null)]);
  assert.equal(row.outcome, "carry");
  assert.equal(row.status, null);
  assert.equal(row.nextBaseline, 20);
});

test("a goal of a service the child has left is not carried forward", () => {
  const rows = rowsFor([goal("a", 60, { therapyId: "ot" })]);
  assert.equal(rows[0].outcome, "service-ended");
  assert.deepEqual(nextMonthGoals(rows, [], ["a"], []), []);
});

test("the suggestion is the next active goal in the list that is not in the plan or already achieved", () => {
  const rows = rowsFor([goal("one", 100), goal("two", 40)]);
  const catalogue = [item("five", 50), item("one", 10), item("two", 20), item("three", 30, false), item("four", 40)];
  assert.deepEqual(nextStepSuggestions(rows, catalogue, []).map((entry) => entry.title), ["four"]);
  assert.deepEqual(nextStepSuggestions(rows, catalogue, ["c-four"]).map((entry) => entry.title), ["five"]);
});

test("two graduated goals never suggest the same goal, and typed goals suggest nothing", () => {
  const rows = rowsFor([goal("one", 100), goal("two", 100), goal("typed", 100, { goalId: null })]);
  const catalogue = [item("one", 10), item("two", 20), item("three", 30)];
  assert.deepEqual(nextStepSuggestions(rows, catalogue, []).map((entry) => entry.title), ["three"]);
});

test("a graduated goal goes on only when kept, and only offered suggestions can be added", () => {
  const rows = rowsFor([goal("one", 100), goal("two", 40)]);
  const suggestions = [{ goalId: "c-three", therapyId: "bt", title: "three", after: "one" }];
  assert.deepEqual(nextMonthGoals(rows, suggestions, [], []).map((entry) => entry.title), ["two"]);
  assert.deepEqual(
    nextMonthGoals(rows, suggestions, ["one"], ["c-three", "c-other"]).map((entry) => [entry.title, entry.baselinePercent]),
    [["one", 100], ["two", 40], ["three", 0]],
  );
});

test("typed goals match by title, ignoring case and punctuation, within one service", () => {
  const typed = (title: string, therapyId = "bt") => ({ therapyId, goalId: null, title });
  assert.equal(sameGoal(typed("Sit still."), typed("sit  still")), true);
  assert.equal(sameGoal(typed("Sit still"), typed("Sit still", "ot")), false);
  assert.equal(sameGoal(typed("Sit still"), { therapyId: "bt", goalId: "x", title: "Sit still" }), false);
});

test("goals go to the following month, across a year end, or to the current month when rollover is overdue", () => {
  assert.equal(rolloverTarget("2026-12-01", "2026-12-01"), "2027-01-01");
  assert.equal(rolloverTarget("2026-12-01", "2027-01-01"), "2027-01-01");
  assert.equal(rolloverTarget("2026-10-01", "2027-01-01"), "2027-01-01");
});

test("only an active month that has started can be finalised", () => {
  assert.equal(reviewRollover("ACTIVE", "2026-12-01", "2026-12-01"), "");
  assert.match(reviewRollover("ACTIVE", "2027-01-01", "2026-12-01"), /not started/);
  assert.match(reviewRollover("PAUSED", "2026-12-01", "2026-12-01"), /Resume/);
  assert.match(reviewRollover("DRAFT", "2026-12-01", "2026-12-01"), /Activate/);
  assert.match(reviewRollover("LOCKED", "2026-12-01", "2026-12-01"), /already locked/);
});

test("the review is out of date when any percent changes, whatever the order", () => {
  const seen = rolloverFingerprint([{ id: "a", percent: 10 }, { id: "b", percent: null }]);
  assert.equal(rolloverFingerprint([{ id: "b", percent: null }, { id: "a", percent: 10 }]), seen);
  assert.notEqual(rolloverFingerprint([{ id: "a", percent: 10 }, { id: "b", percent: 0 }]), seen);
});

test("the rollover page and action admit only a specialist, before anything is read", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const page = read("../../app/(portal)/children/[id]/plans/[month]/rollover/page.tsx");
  assert.ok(page.indexOf('requireRole(["SPECIALIST"])') < page.indexOf("visibleChild(user, id)"));
  assert.match(
    read("./rollover-actions.ts"),
    /finalizeMonth\(formData: FormData\): Promise<void> \{\s*const user = await requireRole\(\["SPECIALIST"\]\);/,
  );
});
