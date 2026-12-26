import assert from "node:assert/strict";
import test from "node:test";
import { kpiValueClass, snapPercent, statusPillClass, STATUS_VARIANTS, KPI_TONES } from "./status.ts";

test("every status variant produces a pill class with the shared base", () => {
  for (const variant of STATUS_VARIANTS) {
    const className = statusPillClass(variant);
    assert.ok(className.startsWith("pill "), variant);
    assert.ok(className.split(" ").length >= 2, `${variant} has no colour class`);
  }
});

test("enrolment and goal states use the theme's colour for their meaning", () => {
  assert.equal(statusPillClass("active"), "pill badge-status--achieved");
  assert.equal(statusPillClass("achieved"), "pill badge-status--achieved");
  assert.equal(statusPillClass("in-progress"), "pill badge-status--in-progress");
  assert.equal(statusPillClass("with-support"), "pill badge-status--with-support");
  assert.equal(statusPillClass("rollover-due"), "pill badge-status--rollover-due");
  assert.equal(statusPillClass("catalog"), "pill badge-goal-catalog");
  assert.equal(statusPillClass("custom"), "pill badge-goal-custom");
  assert.equal(statusPillClass("ai"), "pill badge-ai-draft");
});

test("inactive and paused share the neutral look, so they are not mistaken for an alert", () => {
  assert.equal(statusPillClass("inactive"), statusPillClass("paused"));
  assert.match(statusPillClass("inactive"), /status-pill-neutral/);
});

test("progress moves in steps of 10 and stays within 0 to 100", () => {
  assert.equal(snapPercent(0), 0);
  assert.equal(snapPercent(4), 0);
  assert.equal(snapPercent(5), 10);
  assert.equal(snapPercent(64), 60);
  assert.equal(snapPercent(66), 70);
  assert.equal(snapPercent(100), 100);
  assert.equal(snapPercent(-5), 0);
  assert.equal(snapPercent(105), 100);
});

test("a value that is not a number shows an empty bar, never a broken one", () => {
  assert.equal(snapPercent(Number.NaN), 0);
  assert.equal(snapPercent(Number.POSITIVE_INFINITY), 0);
});

test("every KPI tone has its own value class", () => {
  const classes = KPI_TONES.map(kpiValueClass);
  assert.equal(new Set(classes).size, KPI_TONES.length);
  for (const tone of KPI_TONES) {
    assert.equal(kpiValueClass(tone), `kpi-value kpi-value--${tone}`);
  }
});
