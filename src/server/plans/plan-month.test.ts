import assert from "node:assert/strict";
import test from "node:test";
import { planMonthFrom } from "./rules.ts";

const current = "2026-12-01";

test("the plan page shows the current month when no month is asked for", () => {
  assert.equal(planMonthFrom(undefined, current), current);
});

test("the plan page shows the month asked for in the address, such as the admission month", () => {
  assert.equal(planMonthFrom("2027-01", current), "2027-01-01");
});

test("a month that is not a real month falls back to the current month", () => {
  assert.equal(planMonthFrom("2027-13", current), current);
  assert.equal(planMonthFrom("2027-1", current), current);
  assert.equal(planMonthFrom("January", current), current);
});
