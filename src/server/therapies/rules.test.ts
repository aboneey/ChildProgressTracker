import assert from "node:assert/strict";
import test from "node:test";
import { reviewType, therapyTypeLabel, THERAPY_TYPES } from "./rules.ts";

test("the three choosable types are therapy, education and training", () => {
  assert.deepEqual([...THERAPY_TYPES], ["THERAPY", "EDUCATION", "TRAINING"]);
});

test("a valid type is accepted and returned as stored", () => {
  assert.deepEqual(reviewType("EDUCATION"), { error: "", kind: "EDUCATION" });
});

test("the reserved OTHER type cannot be chosen, so no second Others row can be made", () => {
  const result = reviewType("OTHER");
  assert.equal(result.kind, null);
  assert.match(result.error, /Choose a type/);
});

test("a missing or made-up type is rejected", () => {
  for (const raw of ["", "therapy", "PHYSIO", "THERAPY "]) {
    assert.equal(reviewType(raw).kind, null, JSON.stringify(raw));
  }
});

test("types are shown in plain words, including the built-in Others row", () => {
  assert.equal(therapyTypeLabel("THERAPY"), "Therapy");
  assert.equal(therapyTypeLabel("EDUCATION"), "Education");
  assert.equal(therapyTypeLabel("TRAINING"), "Training");
  assert.equal(therapyTypeLabel("OTHER"), "Other");
});

test("an unknown stored type is shown as stored rather than hidden", () => {
  assert.equal(therapyTypeLabel("SOMETHING_NEW"), "SOMETHING_NEW");
});
