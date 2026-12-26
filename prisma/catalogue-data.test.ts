import assert from "node:assert/strict";
import test from "node:test";
import { BRANCHES, DIAGNOSES, THERAPIES } from "./catalogue-data.ts";

const lower = (value: string) => value.trim().toLowerCase();

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      repeated.add(value);
    }
    seen.add(value);
  }
  return [...repeated];
}

test("branches are the two locations on the proforma", () => {
  assert.deepEqual(
    BRANCHES.map((branch) => branch.name),
    ["Attapur", "Shamshabad"],
  );
});

test("diagnoses match the proforma list, in order, ending with Others", () => {
  assert.deepEqual(
    DIAGNOSES.map((diagnosis) => diagnosis.name),
    [
      "GDD",
      "CP",
      "Motor delay",
      "NDD",
      "ASD",
      "ADHD",
      "ID",
      "SLC Deficits",
      "Visual deficit",
      "Hearing deficit",
      "Cognitive delays",
      "Learning difficulties",
      "SLD",
      "Comorbidities",
      "Genetic disorder",
      "Others / specify",
    ],
  );
});

test("therapies match the proforma list, in order, ending with Others", () => {
  assert.deepEqual(
    THERAPIES.map((therapy) => therapy.name),
    [
      "Physiotherapy",
      "Occupational therapy",
      "Behaviour Therapy",
      "Speech therapy",
      "Autism therapy",
      "Remedial teaching",
      "ADL training",
      "Special school",
      "Vocational training",
      "Others / specify",
    ],
  );
});

test("keys are unique, lower-case and URL-safe, so a seed can recognise a renamed row", () => {
  for (const [label, rows] of [
    ["branches", BRANCHES],
    ["diagnoses", DIAGNOSES],
    ["therapies", THERAPIES],
  ] as const) {
    const keys = rows.map((row) => row.key);
    assert.deepEqual(duplicates(keys), [], `${label} repeat a key`);
    for (const key of keys) {
      assert.match(key, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${label} key "${key}" is not a plain slug`);
    }
  }
});

test("names are unique ignoring case and carry no stray spaces (the database enforces both)", () => {
  for (const [label, rows] of [
    ["branches", BRANCHES],
    ["diagnoses", DIAGNOSES],
    ["therapies", THERAPIES],
  ] as const) {
    const names = rows.map((row) => row.name);
    assert.deepEqual(duplicates(names.map(lower)), [], `${label} repeat a name`);
    for (const name of names) {
      assert.equal(name, name.trim(), `${label} name "${name}" has padding`);
      assert.notEqual(name, "");
    }
  }
});

test("therapy chip labels, when given, are unique ignoring case and carry no stray spaces", () => {
  const labels = THERAPIES.flatMap((row) => (row.shortName ? [row.shortName] : []));
  assert.deepEqual(duplicates(labels.map(lower)), []);
  for (const label of labels) {
    assert.equal(label, label.trim(), `chip label "${label}" has padding`);
  }
});

test("diagnosis codes, when given, are unique ignoring case", () => {
  const codes = DIAGNOSES.flatMap((row) => (row.code ? [lower(row.code)] : []));
  assert.deepEqual(duplicates(codes), []);
});

test("each of diagnoses and therapies has exactly one Others row, and it is last", () => {
  for (const rows of [DIAGNOSES, THERAPIES]) {
    const others = rows.filter((row) => row.isOther === true);
    assert.equal(others.length, 1);
    assert.equal(rows[rows.length - 1], others[0]);
    assert.equal(others[0].key, "other");
  }
});

test("the Others therapy has the shape the database requires", () => {
  const other = THERAPIES.find((row) => row.isOther === true);
  assert.ok(other);
  assert.equal(other.kind, "OTHER");
  assert.equal(other.takesGoals, false);
});

test("no real therapy is of kind OTHER, which the database forbids", () => {
  for (const therapy of THERAPIES.filter((row) => row.isOther !== true)) {
    assert.notEqual(therapy.kind, "OTHER", therapy.name);
  }
});

test("placements are recorded but do not take monthly goals; the clinical therapies do", () => {
  const takesGoals = new Map(THERAPIES.map((row) => [row.key, row.takesGoals]));
  assert.equal(takesGoals.get("special-school"), false);
  assert.equal(takesGoals.get("vocational-training"), false);
  for (const key of [
    "physiotherapy",
    "occupational-therapy",
    "behaviour-therapy",
    "speech-therapy",
    "autism-therapy",
    "remedial-teaching",
    "adl-training",
  ]) {
    assert.equal(takesGoals.get(key), true, key);
  }
});
