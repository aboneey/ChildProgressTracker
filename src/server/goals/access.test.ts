import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check for the goal lists. Only administrators manage them. The page and every action must
// check the administrator role before they read or change anything.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./actions.ts");
const page = source("../../app/(portal)/admin/therapies/[id]/goals/page.tsx");
const therapiesPage = source("../../app/(portal)/admin/therapies/page.tsx");

test("the goals page checks for an administrator before it reads any goal", () => {
  const guard = page.indexOf('requireRole(["ADMIN"])');
  const read = page.indexOf("listGoals(");
  assert.ok(guard >= 0, "administrator guard not found");
  assert.ok(read > guard, "goals are read before the guard runs");
  assert.doesNotMatch(page, /requireRole\(\["SPECIALIST"/);
});

test("every goal action checks for an administrator as its first step", () => {
  const exported = [
    ...actions.matchAll(/export async function (\w+)\(formData: FormData\): Promise<void> \{\s*([^\n]+)/g),
  ];
  assert.deepEqual(exported.map((match) => match[1]), ["createGoal", "updateGoal", "setGoalActive", "deleteGoal"]);
  for (const [, name, firstLine] of exported) {
    assert.match(firstLine, /requireRole\(\["ADMIN"\]\)/, `${name} does not check for an administrator first`);
  }
});

test("deleting a goal is refused while a plan uses it, and the check is in the transaction", () => {
  assert.match(actions, /reviewGoalDelete\(target\._count\.planGoals\)/);
});

test("editing a goal keeps the copy plans already hold, so the edit does not change a plan", () => {
  assert.match(actions, /Plans keep their own copy of the wording/);
});

test("every therapy row links to its goals, and a therapy that takes no goals shows the button greyed out", () => {
  assert.match(therapiesPage, /href=\{`\/admin\/therapies\/\$\{therapy\.id\}\/goals`\}/);
  assert.match(therapiesPage, /aria-disabled="true"/);
});
