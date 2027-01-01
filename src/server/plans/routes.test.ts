import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks for the month-based plan address (decision: /children/[id]/plans/[month]).

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const planPage = source("../../app/(portal)/children/[id]/plans/[month]/page.tsx");
const plansIndex = source("../../app/(portal)/children/[id]/plans/page.tsx");
const oldAddress = source("../../app/(portal)/children/[id]/plan/page.tsx");
const actions = source("./actions.ts");
const settingsActions = source("../children/settings-actions.ts");
const workspace = source("../../components/shell/workspace.ts");
const roster = source("../../app/(portal)/children/page.tsx");

test("a plan address that is not a real month is not found, before anything is read", () => {
  const month = planPage.indexOf("monthFromRoute(month)");
  const read = planPage.indexOf("planForChild(");
  assert.ok(month >= 0 && read > month, "the month is not checked before the plan is read");
  assert.match(planPage, /if \(!monthStart\) \{\s*notFound\(\);/);
});

test("the month is taken from the address, so a plan can never be shown for the wrong month", () => {
  assert.match(planPage, /const \{ id, month \} = await params;/);
  assert.doesNotMatch(planPage, /searchParams: Promise<\{[^}]*month/);
});

test("the plan actions send the user back to the plan's own month", () => {
  assert.match(actions, /planPath\(owned\.childId, owned\.month\.toISOString\(\)\.slice\(0, 7\)\)/);
  assert.match(actions, /planPath\(childId, currentMonth \? currentMonth\.slice\(0, 7\) : ""\)/);
});

test("creating the initial plan from Settings sends the user to that month", () => {
  assert.match(settingsActions, /\/plans\/\$\{monthStart\.slice\(0, 7\)\}\?notice=/);
});

test("the step tab and the roster both open the plans index, which finds the child's plan", () => {
  assert.match(workspace, /return `\$\{base\}\/plans`;/);
  assert.match(roster, /: `\/children\/\$\{row\.id\}\/plans`;/);
});

test("the plans index opens the child's most recent plan, or the current month, and checks visibility first", () => {
  assert.match(plansIndex, /const child = await visibleChild\(user, id\);/);
  assert.match(plansIndex, /latestPlanMonth\(child\.id\)\) \?\? currentMonth\.slice\(0, 7\)/);
  assert.match(plansIndex, /redirect\(`\/children\/\$\{encodeURIComponent\(id\)\}\/plans\/\$\{month\}`\)/);
});

test("the old plan address redirects to the month", () => {
  assert.match(oldAddress, /redirect\(`\/children\/\$\{encodeURIComponent\(id\)\}\/plans\/\$\{month\}`\)/);
});

test("the plan heading holds the month choice and the plan's status, and the choice lists every plan's status", () => {
  const monthSelect = source("../../app/(portal)/children/plan-month-select.tsx");
  const heading = planPage.slice(planPage.indexOf("<div className=\"plan-heading\">"), planPage.indexOf("</div>\n      <ManageStatus"));
  assert.match(heading, /<PlanMonthSelect/);
  assert.match(heading, /<div className="plan-status">/);
  assert.match(heading, /No plan/);
  assert.match(planPage, /planMonthsForChild\(child\.id\)/);
  assert.match(planPage, /label: monthLabel\(`\$\{value\}-01`\),/);
  assert.doesNotMatch(planPage, /PLAN_STATUS_LABEL/);
  const footer = planPage.slice(planPage.indexOf("<PlanGoalsPanel"), planPage.indexOf("/>", planPage.indexOf("editor={")) + 2);
  assert.match(footer, /footerActions=\{/);
  assert.match(footer, /action=\{pausePlan\}/);
  assert.doesNotMatch(heading, /action=\{pausePlan\}/, "Pause is in the footer, not the heading");
  assert.match(monthSelect, /section = "plans"/);
  assert.match(monthSelect, /"Plan month"/);
  assert.match(monthSelect, /router\.push\(`\/children\/\$\{encodeURIComponent\(childId\)\}\/\$\{section\}\/\$\{event\.target\.value\}`\)/);
});

test("the plan screen uses the decided wording: Activate and Save Draft", () => {
  const setup = source("../../app/(portal)/children/plan-setup-form.tsx");
  assert.match(planPage, /Activate plan/);
  assert.match(setup, /Save Draft/);
  assert.doesNotMatch(planPage + setup, /Approve plan|>\s*Save plan\s*</);
});

test("the draft plan uses the setup screen, with one tab per service and the save that the rules check", () => {
  const setup = source("../../app/(portal)/children/plan-setup-form.tsx");
  assert.match(planPage, /<PlanSetupForm/);
  assert.match(setup, /action=\{mode === "draft" \? savePlan : saveActiveGoals\}/);
  assert.match(setup, /role="tablist"/);
  for (const field of ["sessionId", "therapist_", "goal_", "custom_"]) {
    assert.match(setup, new RegExp(field), `the setup screen does not post ${field}`);
  }
});

test("the setup screen adds a custom goal from a button, not a box of lines", () => {
  const setup = source("../../app/(portal)/children/plan-setup-form.tsx");
  assert.match(setup, /Add custom goal/);
  assert.doesNotMatch(setup, /one per line|<textarea/);
  assert.match(setup, /type="hidden" name=\{`custom_\$\{session\.sessionId\}`\}/);
  assert.match(setup, /onSubmit=\{stopIfUnfinished\}/);
});

test("the setup screen marks added goals on the catalogue cards, with no second list", () => {
  const setup = source("../../app/(portal)/children/plan-setup-form.tsx");
  assert.match(setup, /Master goal catalogue · \{countFor\(session\.sessionId\)\} added/);
  assert.doesNotMatch(setup, /Selected goals|Baseline|10% steps|variant="catalog"/);
  assert.doesNotMatch(setup, /type="checkbox"/, "a card is not clickable; only its button adds or removes");
  // Every added goal is posted from the full list, not from the cards the search leaves on screen.
  assert.match(setup, /chosen\.map\(\(goalId\) => \(\s*<input key=\{goalId\} type="hidden" name=\{`goal_\$\{session\.sessionId\}`\}/);
});
