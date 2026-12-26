import assert from "node:assert/strict";
import test from "node:test";
import { therapistDeleteReason } from "./assignment.ts";

test("a therapy with no qualified therapists can be deleted", () => {
  assert.equal(therapistDeleteReason(0), "");
});

test("a therapy with qualified therapists cannot be deleted, and the message says what to do", () => {
  assert.match(therapistDeleteReason(1), /^1 therapist is qualified for this therapy\./);
  assert.match(therapistDeleteReason(3), /^3 therapists are qualified/);
  assert.match(therapistDeleteReason(1), /deactivate the therapy instead/);
});
