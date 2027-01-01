import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PROGRESS_THRESHOLDS,
  goalStatusFor,
  isProgressStep,
  planProgress,
  recordedPercent,
  savedTimeLabel,
  stepPercent,
  thresholdsFrom,
} from "./progress.ts";

test("each press moves progress by 10%, and never past 0 or 100", () => {
  assert.equal(stepPercent(50, 10), 60);
  assert.equal(stepPercent(50, -10), 40);
  assert.equal(stepPercent(100, 10), 100);
  assert.equal(stepPercent(0, -10), 0);
});

test("with the default thresholds, 100% is Achieved, 50 to 90% is In Progress, and below 50% is With Support", () => {
  const t = DEFAULT_PROGRESS_THRESHOLDS;
  assert.equal(goalStatusFor(100, t), "ACHIEVED");
  assert.equal(goalStatusFor(90, t), "IN_PROGRESS");
  assert.equal(goalStatusFor(60, t), "IN_PROGRESS");
  assert.equal(goalStatusFor(50, t), "IN_PROGRESS");
  assert.equal(goalStatusFor(40, t), "WITH_SUPPORT");
  assert.equal(goalStatusFor(0, t), "WITH_SUPPORT");
});

test("a goal that has not been reported has no status", () => {
  assert.equal(goalStatusFor(null, DEFAULT_PROGRESS_THRESHOLDS), null);
});

test("changed thresholds change the status, because they are configuration", () => {
  const strict = { achievedFrom: 90, inProgressFrom: 60 };
  assert.equal(goalStatusFor(90, strict), "ACHIEVED");
  assert.equal(goalStatusFor(60, strict), "IN_PROGRESS");
  assert.equal(goalStatusFor(50, strict), "WITH_SUPPORT");
});

test("a missing setting gives the defaults", () => {
  assert.deepEqual(thresholdsFrom(null), DEFAULT_PROGRESS_THRESHOLDS);
});

test("a valid stored setting is used", () => {
  assert.deepEqual(thresholdsFrom('{"achievedFrom":90,"inProgressFrom":60}'), { achievedFrom: 90, inProgressFrom: 60 });
});

test("an invalid stored setting gives the defaults, so a bad value never stops a plan opening", () => {
  for (const raw of [
    "not json",
    "[]",
    "null",
    '{"achievedFrom":100}',
    '{"achievedFrom":95,"inProgressFrom":50}',
    '{"achievedFrom":100,"inProgressFrom":55}',
    '{"achievedFrom":100,"inProgressFrom":0}',
    '{"achievedFrom":100,"inProgressFrom":110}',
    '{"achievedFrom":50,"inProgressFrom":60}',
  ]) {
    assert.deepEqual(thresholdsFrom(raw), DEFAULT_PROGRESS_THRESHOLDS, raw);
  }
});

test("a percent must be a whole step of 10 from 0 to 100", () => {
  for (const value of [0, 10, 50, 100]) {
    assert.equal(isProgressStep(value), true, String(value));
  }
  for (const value of [-10, 5, 55, 105, 50.5, Number.NaN]) {
    assert.equal(isProgressStep(value), false, String(value));
  }
});

test("the plan's average uses only the reported goals, and counts the achieved ones", () => {
  const summary = planProgress(
    [{ percent: 60 }, { percent: 100 }, { percent: 40 }, { percent: null }],
    DEFAULT_PROGRESS_THRESHOLDS,
  );
  assert.deepEqual(summary, { reported: 3, total: 4, average: 67, achieved: 1 });
});

test("a plan with no reported goals has no average yet", () => {
  assert.deepEqual(planProgress([{ percent: null }, { percent: null }], DEFAULT_PROGRESS_THRESHOLDS), {
    reported: 0,
    total: 2,
    average: null,
    achieved: 0,
  });
});

test("a goal put back to its 0% start is not reported again; from a higher baseline, 0% is a real result", () => {
  assert.equal(recordedPercent(stepPercent(10, -10), 0), null);
  assert.equal(goalStatusFor(recordedPercent(0, 0), DEFAULT_PROGRESS_THRESHOLDS), null);
  assert.equal(recordedPercent(0, 60), 0);
  assert.equal(recordedPercent(10, 0), 10);
  assert.equal(recordedPercent(null, 0), null);
});

test("the last saved time is shown with its date, in the centre's time zone", () => {
  const label = savedTimeLabel(new Date("2026-12-28T20:05:00.000Z"), "Asia/Kolkata").replace(/\s/g, " ");
  assert.match(label, /^29 Dec 2026, 1:35 am$/i);
});
