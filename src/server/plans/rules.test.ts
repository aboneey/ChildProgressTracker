import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOM_GOALS_MAX,
  monthLabel,
  monthStartOf,
  parseCustomGoals,
  reviewNewCustomGoal,
  prefilledTherapist,
  reviewGoalChoice,
  reviewPlanSave,
  reviewTherapistForSession,
  type LibraryGoal,
  type SessionInput,
} from "./rules.ts";

const pairings = [
  { therapyId: "pt", userId: "asha" },
  { therapyId: "sp", userId: "meera" },
  { therapyId: "sp", userId: "dual" },
  { therapyId: "pt", userId: "dual" },
];

const library: LibraryGoal[] = [
  { id: "g-head", therapyId: "pt", title: "Head control", active: true },
  { id: "g-sit", therapyId: "pt", title: "Sit with support", active: true },
  { id: "g-old", therapyId: "pt", title: "Crawling (old wording)", active: false },
  { id: "g-yes", therapyId: "sp", title: "Yes / no", active: true },
];

// ---- the month ----

test("a calendar date maps to the first day of its month", () => {
  assert.equal(monthStartOf("2026-12-19"), "2026-12-01");
  assert.equal(monthStartOf("2026-02-28"), "2026-02-01");
});

test("an impossible or malformed date is not a month", () => {
  assert.equal(monthStartOf("2026-02-30"), null);
  assert.equal(monthStartOf("2026-13-01"), null);
  assert.equal(monthStartOf("19/12/2026"), null);
});

test("a month is shown in words", () => {
  assert.equal(monthLabel("2026-12-01"), "December 2026");
});

// ---- therapist ----

test("a therapist working with the child on that therapy can be chosen; others cannot", () => {
  assert.deepEqual(reviewTherapistForSession("asha", "pt", pairings), { error: "", therapistId: "asha" });
  assert.equal(
    reviewTherapistForSession("meera", "pt", pairings).error,
    "Choose a therapist who works with the child on this therapy.",
  );
});

test("a new session is filled in only when exactly one therapist works with the child on it", () => {
  assert.equal(prefilledTherapist("pt", pairings), null);
  assert.equal(prefilledTherapist("sp", [{ therapyId: "sp", userId: "meera" }]), "meera");
});

// ---- goals from the list ----

test("goals from the list for the session's therapy are accepted in the order given", () => {
  assert.deepEqual(reviewGoalChoice(["g-sit", "g-head"], "pt", library, []), {
    error: "",
    goals: [
      { goalId: "g-sit", title: "Sit with support" },
      { goalId: "g-head", title: "Head control" },
    ],
  });
});

test("a goal from another therapy, or an unknown one, is refused", () => {
  assert.equal(reviewGoalChoice(["g-yes"], "pt", library, []).error, "Choose goals from the list for this therapy.");
  assert.equal(reviewGoalChoice(["made-up"], "pt", library, []).error, "Choose goals from the list for this therapy.");
});

test("a retired goal cannot be newly added, but stays if it is already in the session", () => {
  assert.equal(
    reviewGoalChoice(["g-old"], "pt", library, []).error,
    '"Crawling (old wording)" is no longer on the list and cannot be added.',
  );
  assert.deepEqual(reviewGoalChoice(["g-old"], "pt", library, ["g-old"]), {
    error: "",
    goals: [{ goalId: "g-old", title: "Crawling (old wording)" }],
  });
});

// ---- goals typed in for one plan ----

test("goals typed in are split by line, trimmed, and repeats are kept once", () => {
  assert.deepEqual(parseCustomGoals("  Hold a cup  \n\nhold-a cup.\nReach for toys\n"), {
    error: "",
    goals: ["Hold a cup", "Reach for toys"],
  });
});

test("a goal typed in must fit the length limit, and there is a cap on how many", () => {
  assert.match(parseCustomGoals("x".repeat(201)).error, /200 characters/);
  const many = Array.from({ length: CUSTOM_GOALS_MAX + 1 }, (_, i) => `goal ${i}`).join("\n");
  assert.match(parseCustomGoals(many).error, /at most 20/);
  assert.equal(parseCustomGoals("").goals.length, 0);
});

test("one custom goal is tidied, and refused when the save would drop or refuse it", () => {
  assert.deepEqual(reviewNewCustomGoal("  Hold   a cup ", ["Reach for toys"]), { error: "", title: "Hold a cup" });
  assert.match(reviewNewCustomGoal("   ", []).error, /Type a goal/);
  assert.match(reviewNewCustomGoal("...", []).error, /Type a goal/);
  assert.match(reviewNewCustomGoal("hold-a cup.", ["Hold a cup"]).error, /already added/);
  assert.match(reviewNewCustomGoal("x".repeat(201), []).error, /200 characters/);
  const full = Array.from({ length: 20 }, (_, index) => `Goal ${index}`);
  assert.match(reviewNewCustomGoal("One more", full).error, /at most 20/);
});

// ---- saving a whole plan ----

const existing = [
  { id: "s1", therapyId: "pt", placedGoalIds: ["g-head"] },
  { id: "s2", therapyId: "sp", placedGoalIds: [] as string[] },
];

function session(overrides: Partial<SessionInput> & { id: string }): SessionInput {
  return { therapistId: "", goalIds: [], customGoals: "", ...overrides };
}

test("a valid plan produces one update per session, with its goals", () => {
  const result = reviewPlanSave(
    [
      session({ id: "s1", therapistId: "asha", goalIds: ["g-head", "g-sit"], customGoals: "Hold a cup" }),
      session({ id: "s2", goalIds: ["g-yes"] }),
    ],
    existing,
    pairings,
    library,
  );
  assert.equal(result.error, "");
  assert.deepEqual(result.updates[0], {
    id: "s1",
    therapistId: "asha",
    goals: [
      { goalId: "g-head", title: "Head control" },
      { goalId: "g-sit", title: "Sit with support" },
      { goalId: null, title: "Hold a cup" },
    ],
  });
  assert.deepEqual(result.updates[1].goals, [{ goalId: "g-yes", title: "Yes / no" }]);
});

test("a goal from the list may be placed in only one session of the month", () => {
  const result = reviewPlanSave(
    [session({ id: "s1", goalIds: ["g-head"] }), session({ id: "s2" })],
    [{ id: "s1", therapyId: "pt", placedGoalIds: [] }, { id: "s2", therapyId: "pt", placedGoalIds: [] }],
    pairings,
    library,
  );
  assert.deepEqual(result.updates.length, 2);
  const clash = reviewPlanSave(
    [session({ id: "s1", goalIds: ["g-head"] }), session({ id: "s2", goalIds: ["g-head"] })],
    [{ id: "s1", therapyId: "pt", placedGoalIds: [] }, { id: "s2", therapyId: "pt", placedGoalIds: [] }],
    pairings,
    library,
  );
  assert.equal(clash.error, '"Head control" is already in another session this month.');
  assert.deepEqual(clash.updates, []);
});

test("a session that was added or removed by someone else is refused, not silently dropped", () => {
  assert.equal(reviewPlanSave([session({ id: "s1" })], existing, pairings, library).error, CHANGED_TEXT);
  assert.equal(
    reviewPlanSave([session({ id: "s1" }), session({ id: "s2" }), session({ id: "s3" })], existing, pairings, library).error,
    CHANGED_TEXT,
  );
  assert.equal(
    reviewPlanSave([session({ id: "s1" }), session({ id: "other-plan" })], existing, pairings, library).error,
    CHANGED_TEXT,
  );
});

test("one bad therapist or goal refuses the whole plan, so nothing is half-saved", () => {
  const result = reviewPlanSave(
    [session({ id: "s1", therapistId: "asha" }), session({ id: "s2", goalIds: ["g-old"] })],
    existing,
    pairings,
    library,
  );
  assert.equal(result.error, "Choose goals from the list for this therapy.");
  assert.deepEqual(result.updates, []);
});

const CHANGED_TEXT = "The plan has changed since you opened it. Reload the page and try again.";
