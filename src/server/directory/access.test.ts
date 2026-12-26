import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks for the directory. Who sees which children is tested in children/access.test.ts;
// these make sure the directory and its data query stay on that rule.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const page = source("../../app/(portal)/children/page.tsx");
const home = source("../../app/(portal)/page.tsx");
const query = source("./query.ts");

test("the directory requires a signed-in user before it reads anything", () => {
  const guard = page.indexOf("await requireUser()");
  const read = page.indexOf("loadDirectory(");
  assert.ok(guard >= 0 && read > guard, "the directory reads before the sign-in check");
});

test("every child query is limited to what the viewer can see", () => {
  assert.match(query, /const scope = childScope\(viewer\.role, viewer\.id\)/);
  assert.match(query, /prisma\.child\.findMany\(\{ where: scope/);
  assert.match(query, /const where: Prisma\.ChildWhereInput = \{\s*\.\.\.scope,/);
  assert.doesNotMatch(query, /prisma\.child\.(findMany|count)\(\{\s*where: \{\s*(?!\.\.\.scope)/);
});

test("the KPI cards count everything in scope, not just the filtered table", () => {
  assert.match(query, /const kpis = directoryKpis\(inScope\.map/);
});

test("the new admission button is shown only to people who can enrol children", () => {
  assert.match(page, /canManageChildren\(user\.role\)/);
  assert.match(page, /\+ New Student Admission/);
});

test("the service filter narrows to children enrolled in the chosen service, and stays inside the scope", () => {
  assert.match(query, /filters\.service === ALL_SERVICES \? \{\} : \{ therapies: \{ some: \{ therapyId: filters\.service \} \} \}/);
  assert.match(page, /<select name="service"/);
  assert.match(page, /serviceFilterValue\(query\.service,/);
});

test("the roster shows each service by its short name, with the full name on hover", () => {
  assert.match(query, /chip: enrolment\.therapy\.shortName \?\? enrolment\.therapy\.name/);
  assert.match(page, /title=\{service\.name\}/);
  assert.match(page, /\{service\.chip\}/);
});

test("a specialist's home is the roster, not a separate menu", () => {
  assert.match(home, /if \(user\.role === "SPECIALIST"\) \{\s*redirect\("\/children"\);/);
});

test("the table pages on the server, so only one page of rows is loaded", () => {
  assert.match(query, /skip: \(page - 1\) \* input\.pageSize/);
  assert.match(query, /take: input\.pageSize/);
});
