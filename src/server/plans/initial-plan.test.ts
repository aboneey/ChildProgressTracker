import assert from "node:assert/strict";
import test from "node:test";
import { sessionsForInitialPlan } from "./initial-plan.ts";

test("the initial plan has one session per enrolled service, in the catalogue's order", () => {
  const sessions = sessionsForInitialPlan(
    [
      { therapyId: "speech", sortOrder: 30 },
      { therapyId: "ot", sortOrder: 20 },
    ],
    [],
  );
  assert.deepEqual(
    sessions.map((session) => session.therapyId),
    ["ot", "speech"],
  );
});

test("each session takes the therapist chosen for its service in Settings", () => {
  const sessions = sessionsForInitialPlan(
    [
      { therapyId: "ot", sortOrder: 20 },
      { therapyId: "speech", sortOrder: 30 },
    ],
    [
      { therapyId: "ot", userId: "iyer" },
      { therapyId: "speech", userId: "das" },
    ],
  );
  assert.deepEqual(
    sessions.map((session) => session.therapistId),
    ["iyer", "das"],
  );
});

test("a service with no therapist yet still gets a session, without one (decision D8)", () => {
  const sessions = sessionsForInitialPlan([{ therapyId: "autism", sortOrder: 40 }], []);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].therapistId, null);
});
