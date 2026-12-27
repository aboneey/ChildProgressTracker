import assert from "node:assert/strict";
import test from "node:test";
import { monthFromRoute } from "./rules.ts";

test("a plan address names its month: 2027-01 is the first day of January 2027", () => {
  assert.equal(monthFromRoute("2027-01"), "2027-01-01");
  assert.equal(monthFromRoute("2026-12"), "2026-12-01");
});

test("an address that does not name a real month is not a plan", () => {
  assert.equal(monthFromRoute("2027-13"), null);
  assert.equal(monthFromRoute("2027-00"), null);
  assert.equal(monthFromRoute("2027-1"), null);
  assert.equal(monthFromRoute("January"), null);
  assert.equal(monthFromRoute("2027-01-05"), null);
});
