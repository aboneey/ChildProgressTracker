import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check for the child form and its save path. Saving must check the role first (an
// administrator or a specialist), limit a specialist to their own children, apply the pairing
// rules on the server (not only in the browser), write enrolments and pairings in one transaction,
// and derive the child's therapist list from those pairings.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./actions.ts");
const form = source("../../app/(portal)/children/child-form.tsx");

test("saving a child checks for an administrator or a specialist before it reads or writes anything", () => {
  const guard = actions.indexOf('await requireRole(["ADMIN", "SPECIALIST"]);');
  const read = actions.indexOf("prisma.child.findFirst");
  assert.ok(guard >= 0, "guard call not found");
  assert.ok(read >= 0, "child read not found");
  assert.ok(guard < read, "the child is read before the guard runs");
});

test("a specialist can only load a child they are the specialist for, and cannot change that specialist", () => {
  assert.match(actions, /where: \{ id, \.\.\.childScope\(user\.role, user\.id\) \}/);
  assert.match(actions, /draft\.specialistId = specialistForSave\(/);
});

test("the server applies the enrolment and pairing rules on every save", () => {
  assert.match(actions, /reviewEnrollments\(/);
  assert.match(actions, /reviewPairings\(/);
});

test("enrolments and pairings are written inside the same transaction as the child", () => {
  const transaction = actions.indexOf("prisma.$transaction");
  assert.ok(transaction >= 0, "transaction not found");
  for (const write of [
    "tx.childTherapyEnrollment.createMany",
    "tx.childTherapist.createMany",
    "tx.childAssignment.createMany",
  ]) {
    const at = actions.indexOf(write);
    assert.ok(at > transaction, `${write} is not inside the transaction`);
  }
});

test("pairings are removed before the enrolments they depend on", () => {
  const removePairing = actions.indexOf("tx.childTherapist.deleteMany");
  const removeEnrolment = actions.indexOf("tx.childTherapyEnrollment.deleteMany");
  assert.ok(removePairing >= 0 && removeEnrolment > removePairing, "order of removal is wrong");
});

test("the child's therapist list is derived from the pairings, so access follows the pairings", () => {
  assert.match(actions, /assignedUserIds\(reviewed\.pairings\)/);
  assert.doesNotMatch(actions, /therapistIds/);
});

test("the form offers each therapy's therapists through the shared rule, so browser and server agree", () => {
  assert.match(form, /therapistsForTherapy\(/);
  assert.match(form, /name="pairing"/);
  assert.match(form, /name="enrolledTherapy"/);
});

test("unticking a therapy also clears the therapist chosen for it in the browser", () => {
  assert.match(form, /setPairs\(\(current\) => current\.filter\(\(pairing\) => pairing\.therapyId !== therapyId\)\)/);
});

test("a therapist attached to the child but paired with no therapy is warned about", () => {
  assert.match(form, /unpairedNames/);
  assert.match(source("../../app/(portal)/children/[id]/page.tsx"), /unpairedNames/);
});

test("a specialist sees their name in place of the specialist choice, and the server still sets it", () => {
  assert.match(form, /lockedSpecialist \?/);
  assert.match(form, /type="hidden" name="specialistId"/);
});
