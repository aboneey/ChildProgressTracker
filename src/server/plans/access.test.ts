import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check for the therapy plan. Only a child's own specialist may create or change a
// plan. The rules are tested in rules.test.ts; these checks keep the page and both actions wired to
// the specialist check and to the ownership check.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./actions.ts");
const page = source("../../app/(portal)/children/[id]/plans/[month]/page.tsx");

test("the plan page admits only a specialist, before it reads anything", () => {
  const guard = page.indexOf('requireRole(["SPECIALIST"])');
  const read = page.indexOf("visibleChild(");
  assert.ok(guard >= 0, "specialist guard not found");
  assert.ok(read > guard, "the plan is read before the guard runs");
  assert.doesNotMatch(page, /requireRole\(\["ADMIN"/);
});

test("the plan page is rendered per request, never cached", () => {
  assert.match(page, /export const dynamic = "force-dynamic"/);
});

test("every plan action checks for a specialist as its first step", () => {
  const exported = [
    ...actions.matchAll(/export async function (\w+)\(formData: FormData\): Promise<void> \{\s*([^\n]+)/g),
  ];
  assert.deepEqual(exported.map((match) => match[1]), ["createPlan", "savePlan", "approvePlan", "pausePlan", "resumePlan", "saveActiveGoals"]);
  for (const [, name, firstLine] of exported) {
    assert.match(firstLine, /requireRole\(\["SPECIALIST"\]\)/, `${name} does not check for a specialist first`);
  }
});

test("creating a plan only applies to a child the current specialist owns", () => {
  assert.match(actions, /where: \{ id: childId, specialistId: user\.id \}/);
});

test("saving a plan only applies when the plan's child is owned by the current specialist, checked again inside the transaction", () => {
  assert.match(actions, /owned\.child\.specialistId === user\.id/);
  assert.match(actions, /plan\.child\.specialistId !== user\.id/);
});

test("a plan's sessions and their therapists are written in one serializable transaction", () => {
  assert.match(actions, /prisma\.\$transaction\(async \(tx\)[\s\S]*SERIALIZABLE/);
  assert.match(actions, /tx\.planSession\.update\(/);
});

test("the child page shows the workspace header and tabs for the signed-in role", () => {
  const childPage = source("../../app/(portal)/children/[id]/page.tsx");
  assert.match(childPage, /<ChildWorkspaceHeader[\s\S]*?role=\{user\.role\}/);
  // Which tabs each role sees, including the plan tab for specialists only, is tested in
  // components/shell/workspace.test.ts.
});
