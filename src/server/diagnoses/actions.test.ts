import assert from "node:assert/strict";
import { test } from "node:test";
import {
  destinationOf,
  fake,
  formOf,
  installCatalogueMocks,
  messageOf,
  resetFake,
  type Row,
  type Role,
} from "@/test-support/catalogue-fakes.ts";

installCatalogueMocks({
  table: "diagnosis",
  queryModule: "@/server/diagnoses/query",
  usageExport: "countChildrenUsingDiagnosis",
});

const actions = await import("./actions.ts");

const seed: Row[] = [
  { id: "cp", name: "CP", code: null, active: true, isOther: false, sortOrder: 20 },
  { id: "adhd", name: "ADHD", code: "ADHD", active: true, isOther: false, sortOrder: 50 },
  { id: "asd", name: "ASD", code: "ASD", active: true, isOther: false, sortOrder: 60 },
  { id: "other", name: "Others / specify", code: null, active: true, isOther: true, sortOrder: 160 },
];

function fresh(role: Role | null = "ADMIN") {
  resetFake(seed, role);
}

const BUILT_IN = /built in/;

// ---- who may call the actions ----

const everyAction: [string, () => Promise<void>][] = [
  ["createDiagnosis", () => actions.createDiagnosis(formOf({ name: "Dyslexia" }))],
  ["updateDiagnosis", () => actions.updateDiagnosis(formOf({ id: "cp", name: "Renamed", code: "" }))],
  ["setDiagnosisActive", () => actions.setDiagnosisActive(formOf({ id: "cp", active: "false" }))],
  ["deleteDiagnosis", () => actions.deleteDiagnosis(formOf({ id: "cp" }))],
];

for (const [name, call] of everyAction) {
  test(`${name}: a signed-out visitor is sent to sign in, and nothing is read or written`, async () => {
    fresh(null);
    assert.equal(await destinationOf(call), "/login");
    assert.equal(fake.reads, 0);
    assert.equal(fake.writes, 0);
  });

  for (const role of ["STAFF", "SPECIALIST"] as const) {
    test(`${name}: a ${role} account is refused, and nothing is read or written`, async () => {
      fresh(role);
      assert.equal(await destinationOf(call), "/forbidden");
      assert.equal(fake.reads, 0);
      assert.equal(fake.writes, 0);
      assert.equal(fake.rows.length, seed.length);
    });
  }
}

// ---- add ----

test("an administrator can add a diagnosis, placed after the existing ones", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createDiagnosis(formOf({ name: "  Dyslexia  ", code: "" })),
  );
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Added Dyslexia." });
  const added = fake.rows.find((row) => row.name === "Dyslexia");
  assert.ok(added);
  assert.equal(added.code, null);
  assert.equal(added.active, true);
  assert.equal(added.isOther, false);
  assert.equal(added.sortOrder, 170);
});

test("a short form is stored when given, trimmed", async () => {
  fresh();
  await destinationOf(() => actions.createDiagnosis(formOf({ name: "Dyspraxia", code: " DCD " })));
  assert.equal(fake.rows.find((row) => row.name === "Dyspraxia")?.code, "DCD");
});

test("a name already used in another capitalisation is refused, and nothing is written", async () => {
  fresh();
  const to = await destinationOf(() => actions.createDiagnosis(formOf({ name: "cp", code: "" })));
  assert.equal(messageOf(to).text, 'A diagnosis named "CP" already exists.');
  assert.equal(fake.writes, 0);
});

test("a blank name is refused", async () => {
  fresh();
  const to = await destinationOf(() => actions.createDiagnosis(formOf({ name: "   " })));
  assert.equal(messageOf(to).text, "Enter a diagnosis name.");
  assert.equal(fake.writes, 0);
});

test("a short form already used by another diagnosis is refused", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createDiagnosis(formOf({ name: "Attention disorder", code: "adhd" })),
  );
  assert.equal(messageOf(to).text, 'The short form "ADHD" is already used.');
  assert.equal(fake.writes, 0);
});

test("a short form with characters that are not allowed is refused", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createDiagnosis(formOf({ name: "Odd", code: "<b>" })),
  );
  assert.match(messageOf(to).text, /Use letters/);
  assert.equal(fake.writes, 0);
});

test("if the database reports a duplicate that raced past the check, the person sees a clear message", async () => {
  fresh();
  fake.failNext = "P2002";
  const to = await destinationOf(() => actions.createDiagnosis(formOf({ name: "Dyslexia" })));
  assert.deepEqual(messageOf(to), {
    kind: "error",
    text: "A diagnosis with this name or short form already exists.",
  });
});

test("if two administrators collide, the person is asked to try again", async () => {
  fresh();
  fake.failNext = "P2034";
  const to = await destinationOf(() => actions.createDiagnosis(formOf({ name: "Dyslexia" })));
  assert.match(messageOf(to).text, /Try again/);
});

test("an unexpected database error is not hidden", async () => {
  fresh();
  fake.failNext = "P9999";
  await assert.rejects(
    () => actions.createDiagnosis(formOf({ name: "Dyslexia" })),
    (error: unknown) => (error as { code?: string }).code === "P9999",
  );
});

// ---- edit ----

test("an administrator can rename a diagnosis and change its short form", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateDiagnosis(formOf({ id: "cp", name: "Cerebral palsy", code: "CP" })),
  );
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Saved Cerebral palsy." });
  const row = fake.rows.find((candidate) => candidate.id === "cp");
  assert.equal(row?.name, "Cerebral palsy");
  assert.equal(row?.code, "CP");
});

test("clearing a short form removes it", async () => {
  fresh();
  await destinationOf(() => actions.updateDiagnosis(formOf({ id: "asd", name: "ASD", code: "" })));
  assert.equal(fake.rows.find((row) => row.id === "asd")?.code, null);
});

test("a diagnosis can keep its own name and short form while being saved", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateDiagnosis(formOf({ id: "asd", name: "asd", code: "ASD" })),
  );
  assert.equal(messageOf(to).kind, "notice");
});

test("renaming to another diagnosis's name is refused and the row is unchanged", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateDiagnosis(formOf({ id: "cp", name: "adhd", code: "" })),
  );
  assert.match(messageOf(to).text, /already exists/);
  assert.equal(fake.rows.find((row) => row.id === "cp")?.name, "CP");
});

test("the built-in Others row cannot be renamed", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateDiagnosis(formOf({ id: "other", name: "Other", code: "" })),
  );
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.find((row) => row.id === "other")?.name, "Others / specify");
});

test("editing a diagnosis that no longer exists gives a clear message", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateDiagnosis(formOf({ id: "gone", name: "Anything", code: "" })),
  );
  assert.match(messageOf(to).text, /not found/);
});

// ---- deactivate / activate ----

test("an administrator can deactivate a diagnosis and activate it again", async () => {
  fresh();
  const off = await destinationOf(() => actions.setDiagnosisActive(formOf({ id: "cp", active: "false" })));
  assert.deepEqual(messageOf(off), { kind: "notice", text: "CP is deactivated." });
  assert.equal(fake.rows.find((row) => row.id === "cp")?.active, false);

  const on = await destinationOf(() => actions.setDiagnosisActive(formOf({ id: "cp", active: "true" })));
  assert.deepEqual(messageOf(on), { kind: "notice", text: "CP is active." });
  assert.equal(fake.rows.find((row) => row.id === "cp")?.active, true);
});

test("a diagnosis that children use can still be deactivated", async () => {
  fresh();
  fake.usage.set("cp", 5);
  await destinationOf(() => actions.setDiagnosisActive(formOf({ id: "cp", active: "false" })));
  assert.equal(fake.rows.find((row) => row.id === "cp")?.active, false);
});

test("the built-in Others row cannot be deactivated", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.setDiagnosisActive(formOf({ id: "other", active: "false" })),
  );
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.find((row) => row.id === "other")?.active, true);
});

// ---- delete ----

test("an administrator can delete a diagnosis that no child uses", async () => {
  fresh();
  const to = await destinationOf(() => actions.deleteDiagnosis(formOf({ id: "cp" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Deleted CP." });
  assert.equal(fake.rows.some((row) => row.id === "cp"), false);
});

test("a diagnosis that children use is not deleted, and the reason says to deactivate it", async () => {
  fresh();
  fake.usage.set("cp", 1);
  const to = await destinationOf(() => actions.deleteDiagnosis(formOf({ id: "cp" })));
  assert.equal(messageOf(to).text, "1 child uses this diagnosis. Deactivate it instead.");
  assert.equal(fake.rows.some((row) => row.id === "cp"), true);
});

test("the built-in Others row cannot be deleted", async () => {
  fresh();
  const to = await destinationOf(() => actions.deleteDiagnosis(formOf({ id: "other" })));
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.some((row) => row.id === "other"), true);
});

test("deleting a diagnosis that no longer exists gives a clear message", async () => {
  fresh();
  const to = await destinationOf(() => actions.deleteDiagnosis(formOf({ id: "gone" })));
  assert.match(messageOf(to).text, /not found/);
});
