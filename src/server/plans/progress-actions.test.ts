import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks for recording progress and for changing goals on an active plan.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const progress = source("./progress-actions.ts");
const actions = source("./actions.ts");
const tracking = source("../../app/(portal)/children/plan-tracking.tsx");

test("recording progress checks the specialist and the plan's state before it writes", () => {
  assert.match(progress, /const user = await requireRole\(\["SPECIALIST"\]\);/);
  assert.match(progress, /goal\.plan\.child\.specialistId !== user\.id/);
  assert.match(progress, /goal\.plan\.status !== "ACTIVE"/);
  assert.ok(progress.indexOf("goal.plan.status !== \"ACTIVE\"") < progress.indexOf("tx.planSessionGoal.update"));
});

test("each progress save writes one audit entry, inside its transaction, and only when something changed", () => {
  assert.equal(progress.split("await writeAudit(tx, {").length - 1, 1);
  assert.match(progress, /if \(!unchanged\)/);
  assert.match(progress, /prisma\.\$transaction\(async \(tx\)/);
});

test("progress percents are checked as steps of 10 before anything is written", () => {
  assert.match(progress, /isProgressStep\(submitted\)/);
  assert.ok(progress.indexOf("isProgressStep(submitted)") < progress.indexOf("prisma.$transaction"));
});

test("the progress action file exports only server actions (Next allows nothing else from a server module)", () => {
  const exported = [...progress.matchAll(/^export (?!type)(\w+ )?(\w+)/gm)].map((match) => match[0]);
  for (const line of exported) {
    assert.match(line, /export async function/, line);
  }
});

test("saving goal changes on an active plan keeps the goals that stay, and checks the plan is active", () => {
  const body = actions.slice(actions.indexOf("export async function saveActiveGoals("));
  assert.match(body, /const user = await requireRole\(\["SPECIALIST"\]\);/);
  assert.match(body, /plan\.status !== "ACTIVE"/);
  assert.match(body, /reviewPlanSave\(/);
  assert.match(body, /baselinePercent: 0/);
  // A goal that stays is moved or re-sorted, never deleted and created again, so its progress is kept.
  assert.doesNotMatch(body, /planSessionGoal\.deleteMany\(\{ where: \{ planId: plan\.id \} \}\)/);
});

test("changing goals on an active plan writes one audit entry for the change", () => {
  const body = actions.slice(actions.indexOf("export async function saveActiveGoals("));
  assert.equal(body.split("await writeAudit(tx, {").length - 1, 1);
  assert.match(body, /action: "plan\.goals\.change"/);
});

test("the tracking view saves each change through the progress action, and shows the status from the percent", () => {
  assert.match(tracking, /saveGoalProgress\(goal\.id, percent, note\)/);
  assert.match(tracking, /goalStatusFor\(/);
  assert.match(tracking, /aria-label=\{`Increase progress for/);
});

test("a goal saved before the page was opened shows when it was last saved, not that it is unsaved", () => {
  const page = source("../../app/(portal)/children/[id]/plans/[month]/page.tsx");
  assert.match(page, /savedAt: savedAtFor\(goal\.id\)/);
  assert.match(tracking, /savedAt: goal\.savedAt/);
  assert.match(source("./query.ts"), /action: "plan\.progress"/);
});
