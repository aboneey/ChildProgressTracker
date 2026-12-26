import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check for the branch wiring. The rules are tested in branch.test.ts; these checks
// make sure the save path, the list, the API and the branch count all use them.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./actions.ts");
const query = source("./query.ts");
const listPage = source("../../app/(portal)/children/page.tsx");
const api = source("../../app/api/children/route.ts");
const branchQuery = source("../branches/query.ts");
const branchActions = source("../branches/actions.ts");

test("saving a child checks the branch against the rule before writing anything", () => {
  const check = actions.indexOf("reviewBranchChoice(");
  const write = actions.indexOf("prisma.$transaction");
  assert.ok(check >= 0, "branch rule not applied on save");
  assert.ok(check < write, "branch is checked after the transaction starts");
});

test("the branch a child is saved with is the one checked, and it is written with the child", () => {
  assert.match(actions, /branchId: value\.branchId,/);
  assert.match(actions, /value: \{ \.\.\.reviewed\.value, therapyIds: enrolment\.therapyIds, branchId: branch\.branchId \}/);
});

test("the list narrows to one branch only when a branch is chosen", () => {
  assert.match(query, /\.\.\.\(filters\.branch === ALL_BRANCHES \? \{\} : \{ branchId: filters\.branch \}\)/);
});

test("the children page offers a branch filter and keeps it when searching", () => {
  assert.match(listPage, /name="branch"/);
  assert.match(listPage, /defaultValue=\{filters\.branch\}/);
  assert.match(listPage, /filters\.branch !== ALL_BRANCHES/);
});

test("the children API accepts the branch filter and reports each child's branch", () => {
  assert.match(api, /branch: url\.searchParams\.get\("branch"\)/);
  assert.match(api, /branch: child\.branch\.name/);
});

test("the branch count is the number of children that belong to the branch", () => {
  assert.match(branchQuery, /client\.child\.count\(\{ where: \{ branchId \} \}\)/);
});

test("deleting a branch that children still use is refused by the database, and the message says so", () => {
  assert.match(branchActions, /error\.code === "P2003"/);
  assert.match(branchActions, /Children still belong to this branch/);
});
