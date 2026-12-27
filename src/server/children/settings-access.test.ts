import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks for the profile and therapy settings: who may open and save them, that the save is one
// transaction with its audit entry, and that the form posts the fields the action reads.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./settings-actions.ts");
const write = source("./settings-write.ts");
const page = source("../../app/(portal)/children/[id]/settings/page.tsx");
const form = source("../../app/(portal)/children/settings-form.tsx");
const childPage = source("../../app/(portal)/children/[id]/page.tsx");
const initialPlan = source("../plans/initial-plan.ts");

test("saving the settings checks for an administrator or a specialist before it reads anything", () => {
  const body = actions.slice(actions.indexOf("export async function saveSettings("));
  assert.match(body, /\{\s*const user = await requireRole\(\["ADMIN", "SPECIALIST"\]\);/);
  assert.ok(body.indexOf("requireRole") < body.indexOf("prisma.child.findFirst"));
});

test("a specialist can only save settings for a child they are the specialist for", () => {
  assert.match(actions, /where: \{ id, \.\.\.childScope\(user\.role, user\.id\) \}/);
  assert.match(actions, /specialistForSave\(user\.role, user\.id, row\.specialistId, submittedSpecialist\)/);
});

test("the server applies the settings rules on every save, not only the browser", () => {
  assert.match(actions, /reviewSettings\(\{/);
});

test("the save is one transaction, and the change and its audit entry are written inside it", () => {
  assert.match(actions, /prisma\.\$transaction\(async \(tx\) => \{\s*const written = await writeSettings\(tx,/);
  assert.equal(write.split("await writeAudit(tx, {").length - 1, 1);
  assert.doesNotMatch(write, /\bprisma\./, "the writer must use the transaction it is given");
  assert.doesNotMatch(actions, /await prisma\.(child|childTherapist|childAssignment)\.(create|createMany|update|updateMany|delete|deleteMany)\(/);
});

test("access follows the pairings: the writer derives the child's assignments from them", () => {
  assert.match(write, /assignedUserIds\(input\.pairings\)/);
  assert.match(write, /tx\.childAssignment\.createMany/);
});

test("the settings page is for administrators and the child's specialist only", () => {
  assert.match(page, /if \(!canManageChildren\(user\.role\)\) \{\s*notFound\(\);/);
  assert.match(page, /const child = await visibleChild\(user, id\);/);
});

test("each service offers only therapists in the child's branch who are qualified for it, or already paired", () => {
  assert.match(page, /person\.branchId === child\.branch\.id/);
  assert.match(page, /person\.therapyIds\.includes\(therapy\.id\)/);
  assert.match(page, /paired\.includes\(person\.id\)/);
});

test("a therapist attached to the child but assigned to no service is warned about", () => {
  assert.match(page, /unpairedUserIds\(assignedIds, pairings\)/);
  assert.match(form, /assigned to no\s+service/);
});

test("the form posts the fields the action reads, and the lead specialist is fixed for a specialist", () => {
  for (const name of ["id", "specialistId", "pairing"]) {
    assert.match(form, new RegExp(`name="${name}"`), `the form does not post "${name}"`);
  }
  assert.match(form, /lockedSpecialist \?/);
  assert.match(actions, /formData\.getAll\("pairing"\)/);
});

test("the child's page no longer carries the old combined form; settings have their own page", () => {
  assert.doesNotMatch(childPage, /child-form|ChildForm/);
  assert.doesNotMatch(childPage, /#settings/);
});

test("the second button creates the initial plan only for the child's specialist, and says why it cannot", () => {
  assert.match(form, /name="intent"\s+value="plan"/);
  assert.match(form, /Save &amp; Create Initial Monthly Plan →/);
  assert.match(form, /id="create-plan-note"/);
  assert.match(page, /Only the child's specialist can create the initial plan\./);
  assert.match(actions, /if \(createPlan && user\.role !== "SPECIALIST"\)/);
});

test("the initial plan is created in the same transaction as the settings, and a refused plan undoes the settings", () => {
  assert.match(actions, /prisma\.\$transaction\(async \(tx\) => \{\s*const written = await writeSettings\(tx,/);
  assert.match(actions, /createInitialPlan\(tx, \{/);
  assert.match(actions, /class SaveRefused/);
  assert.match(actions, /throw new SaveRefused\(written\.error\)/);
});

test("the initial plan is audited inside its transaction and touches the database only through it", () => {
  assert.match(initialPlan, /await writeAudit\(tx, \{/);
  assert.doesNotMatch(initialPlan, /\bprisma\./);
});
