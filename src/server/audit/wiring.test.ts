import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks: the child and account actions write their audit entry inside the same transaction as
// the change, and nothing writes to these tables outside a transaction.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

// The text of one exported action: from its declaration to the next exported function.
function actionBody(text: string, name: string): string {
  const start = text.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `${name} is not exported`);
  const next = text.indexOf("\nexport async function ", start + 1);
  return text.slice(start, next === -1 ? undefined : next);
}

const children = source("../children/actions.ts");
const accounts = source("../auth/actions.ts");

test("saving a child writes its audit entry inside the transaction that makes the change", () => {
  const transaction = children.indexOf("prisma.$transaction(async (tx)");
  const audit = children.indexOf("await writeAudit(tx, {");
  const commit = children.indexOf("return child.id;", transaction);
  assert.ok(transaction >= 0, "the child save has no transaction");
  assert.ok(audit > transaction && audit < commit, "the audit entry is not written inside the transaction");
});

test("no child is written outside the transaction", () => {
  assert.doesNotMatch(children, /await prisma\.child\.(create|update|updateMany|delete|deleteMany)\(/);
});

test("every account change writes its audit entry inside the transaction that makes the change", () => {
  for (const name of ["createAccount", "setAccountActive", "setAccountRole", "setTemporaryPassword", "changePassword"]) {
    const body = actionBody(accounts, name);
    assert.match(body, /await prisma\.\$transaction\(async \(tx\) =>/, `${name} has no transaction`);
    assert.match(body, /await writeAudit\(tx, \{/, `${name} does not write an audit entry`);
  }
});

test("no account or session is written outside a transaction", () => {
  assert.doesNotMatch(accounts, /await prisma\.(user|session)\.(create|update|updateMany|delete|deleteMany)\(/);
});

// The catalogue screens: every change is one transaction, and each transaction writes its audit entry.
const catalogues = {
  branches: source("../branches/actions.ts"),
  diagnoses: source("../diagnoses/actions.ts"),
  therapies: source("../therapies/actions.ts"),
  goals: source("../goals/actions.ts"),
};

test("every catalogue change writes its audit entry inside its transaction", () => {
  for (const [name, text] of Object.entries(catalogues)) {
    const transactions = text.split("prisma.$transaction(").length - 1;
    const audits = text.split("await writeAudit(tx, {").length - 1;
    assert.ok(transactions > 0, `${name} has no transactions`);
    assert.equal(audits, transactions, `${name}: ${audits} audit entries for ${transactions} transactions`);
  }
});

const intakeActions = source("../children/intake-actions.ts");
const intakeWrite = source("../children/intake-write.ts");

test("the proforma save checks the role before it reads or writes anything", () => {
  const body = actionBody(intakeActions, "saveIntake");
  assert.match(body, /\{\s*const user = await requireRole\(\["ADMIN", "SPECIALIST"\]\);/);
});

test("the proforma save writes its child, diagnoses and services inside one transaction, with its audit entry", () => {
  assert.match(intakeActions, /prisma\.\$transaction\(\(tx\) =>\s*writeIntake\(tx,/);
  assert.equal(intakeWrite.split("await writeAudit(tx, {").length - 1, 1);
  assert.doesNotMatch(intakeWrite, /\bprisma\./, "the writer must use the transaction it is given");
  assert.doesNotMatch(
    intakeActions,
    /await prisma\.(child|childDiagnosis|childTherapyEnrollment)\.(create|createMany|update|updateMany|delete|deleteMany)\(/,
  );
});

test("no catalogue table is written outside a transaction", () => {
  for (const [name, text] of Object.entries(catalogues)) {
    assert.doesNotMatch(
      text,
      /await prisma\.(branch|diagnosis|therapy|therapyGoal)\.(create|createMany|update|updateMany|delete|deleteMany)\(/,
      name,
    );
  }
});
