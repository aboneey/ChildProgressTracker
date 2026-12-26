import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, passwordProblem, verifyPassword } from "./password.ts";

test("a password shorter than 10 characters is rejected", () => {
  assert.equal(passwordProblem("short"), "Use a password between 10 and 200 characters.");
  assert.equal(passwordProblem("long-enough"), null);
});

test("a stored password matches only the same password", async () => {
  const stored = await hashPassword("local-staff-pass");
  assert.equal(await verifyPassword("local-staff-pass", stored), true);
  assert.equal(await verifyPassword("local-staff-pass-x", stored), false);
  assert.equal(await verifyPassword("local-staff-pass", "not-a-hash"), false);
});
