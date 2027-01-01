// Rules for a child's monthly therapy plan. No database or framework imports, so every rule can
// be tested on its own.

import type { Pairing } from "@/server/children/eligibility";
import { GOAL_TITLE_MAX, goalKey } from "@/server/goals/rules";


export const CUSTOM_GOALS_MAX = 20;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// A plan covers one calendar month. It is stored as the first day of that month, for example
// "2026-12-01". Returns null if the input is not a valid calendar date.
export function monthStartOf(calendarDate: string): string | null {
  const match = DATE.exec(calendarDate);
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const real = new Date(Date.UTC(year, month - 1, day));
  if (real.getUTCFullYear() !== year || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) {
    return null;
  }
  return `${match[1]}-${match[2]}-01`;
}

// The first day of the month named in a plan address ("2027-01" gives "2027-01-01"), or null when the address
// does not name a real month. A plan page for an address that is not a month is not found.
export function monthFromRoute(raw: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(raw)) {
    return null;
  }
  return monthStartOf(`${raw}-01`);
}

// "December 2026", for headings and messages.
export function monthLabel(monthStart: string): string {
  const date = new Date(`${monthStart}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" }).format(date);
}


// The therapist a session may be given: one who is working with the child on that therapy.
// Blank means no therapist yet.
export function reviewTherapistForSession(
  therapistId: string,
  therapyId: string,
  pairings: readonly Pairing[],
): { error: string; therapistId: string | null } {
  const id = therapistId.trim();
  if (id === "") {
    return { error: "", therapistId: null };
  }
  const working = pairings.some((pairing) => pairing.therapyId === therapyId && pairing.userId === id);
  if (!working) {
    return { error: "Choose a therapist who works with the child on this therapy.", therapistId: null };
  }
  return { error: "", therapistId: id };
}

// A new session starts with its therapist filled in when exactly one therapist works with the
// child on that therapy. With none or several, the specialist chooses.
export function prefilledTherapist(therapyId: string, pairings: readonly Pairing[]): string | null {
  const people = [
    ...new Set(pairings.filter((pairing) => pairing.therapyId === therapyId).map((pairing) => pairing.userId)),
  ];
  return people.length === 1 ? people[0] : null;
}

// Goals typed in for one session, one per line. Repeats (ignoring case and punctuation) are kept
// once. A line is limited in length, and there is a cap on how many a session can take.
export function parseCustomGoals(raw: string): { error: string; goals: string[] } {
  const goals: string[] = [];
  const seen = new Set<string>();
  for (const line of raw.split(/\r?\n/)) {
    const title = line.trim().replace(/\s+/g, " ");
    if (title === "") {
      continue;
    }
    if (title.length > GOAL_TITLE_MAX) {
      return { error: `Use ${GOAL_TITLE_MAX} characters or fewer for each goal.`, goals: [] };
    }
    const key = goalKey(title);
    if (key === "" || seen.has(key)) {
      continue;
    }
    seen.add(key);
    goals.push(title);
  }
  if (goals.length > CUSTOM_GOALS_MAX) {
    return { error: `Add at most ${CUSTOM_GOALS_MAX} goals of your own to one session.`, goals: [] };
  }
  return { error: "", goals };
}

// One goal typed in the "Add custom goal" box, checked against the session's other custom goals. It
// refuses what parseCustomGoals would drop or refuse on save, while the goal can still be corrected.
export function reviewNewCustomGoal(raw: string, existing: readonly string[]): { error: string; title: string } {
  const title = raw.trim().replace(/\s+/g, " ");
  const key = goalKey(title);
  if (key === "") {
    return { error: "Type a goal, using English letters or numbers.", title: "" };
  }
  if (existing.some((goal) => goalKey(goal) === key)) {
    return { error: "This goal is already added.", title: "" };
  }
  const { error } = parseCustomGoals([...existing, title].join("\n"));
  return error ? { error, title: "" } : { error: "", title };
}

export type LibraryGoal = { id: string; therapyId: string; title: string; active: boolean };

// The goals chosen from the list for one session. A retired goal stays available only where it
// is already in the session, so a plan can be saved without losing it.
export function reviewGoalChoice(
  goalIds: readonly string[],
  therapyId: string,
  library: readonly LibraryGoal[],
  alreadyInSession: readonly string[],
): { error: string; goals: { goalId: string; title: string }[] } {
  const ids = [...new Set(goalIds.map((id) => id.trim()).filter(Boolean))];
  const byId = new Map(library.map((goal) => [goal.id, goal]));
  const kept = new Set(alreadyInSession);
  const goals: { goalId: string; title: string }[] = [];
  for (const id of ids) {
    const goal = byId.get(id);
    if (!goal || goal.therapyId !== therapyId) {
      return { error: "Choose goals from the list for this therapy.", goals: [] };
    }
    if (!goal.active && !kept.has(id)) {
      return { error: `"${goal.title}" is no longer on the list and cannot be added.`, goals: [] };
    }
    goals.push({ goalId: goal.id, title: goal.title });
  }
  return { error: "", goals };
}

export type SessionInput = {
  id: string;
  therapistId: string;
  goalIds: readonly string[];
  customGoals: string;
};

export type ExistingSession = {
  id: string;
  therapyId: string;
  /** Goals from the list already placed in this session. */
  placedGoalIds: readonly string[];
};

export type PlannedGoal = { goalId: string | null; title: string };
export type SessionUpdate = {
  id: string;
  therapistId: string | null;
  goals: PlannedGoal[];
};

const CHANGED = "The plan has changed since you opened it. Reload the page and try again.";

// Checks a whole plan as submitted. The plan must contain exactly the sessions that were submitted,
// so that a session added or removed by someone else is never silently dropped. A goal from the
// list may appear in only one session of a month.
export function reviewPlanSave(
  submitted: readonly SessionInput[],
  existing: readonly ExistingSession[],
  pairings: readonly Pairing[],
  library: readonly LibraryGoal[],
): { error: string; updates: SessionUpdate[] } {
  const refuse = (error: string) => ({ error, updates: [] as SessionUpdate[] });

  const existingById = new Map(existing.map((session) => [session.id, session]));
  const submittedIds = submitted.map((session) => session.id);
  const sameSessions =
    submittedIds.length === existing.length &&
    new Set(submittedIds).size === submittedIds.length &&
    submittedIds.every((id) => existingById.has(id));
  if (!sameSessions) {
    return refuse(CHANGED);
  }

  const updates: SessionUpdate[] = [];
  const sessionOfGoal = new Map<string, string>();
  const titleOfGoal = new Map(library.map((goal) => [goal.id, goal.title]));
  for (const session of submitted) {
    const current = existingById.get(session.id);
    if (!current) {
      return refuse(CHANGED);
    }
    const therapist = reviewTherapistForSession(session.therapistId, current.therapyId, pairings);
    if (therapist.error) {
      return refuse(therapist.error);
    }
    const chosen = reviewGoalChoice(session.goalIds, current.therapyId, library, current.placedGoalIds);
    if (chosen.error) {
      return refuse(chosen.error);
    }
    const own = parseCustomGoals(session.customGoals);
    if (own.error) {
      return refuse(own.error);
    }

    for (const goal of chosen.goals) {
      const other = sessionOfGoal.get(goal.goalId);
      if (other !== undefined && other !== session.id) {
        return refuse(`"${titleOfGoal.get(goal.goalId) ?? goal.title}" is already in another session this month.`);
      }
      sessionOfGoal.set(goal.goalId, session.id);
    }

    updates.push({
      id: session.id,
      therapistId: therapist.therapistId,
      goals: [
        ...chosen.goals.map((goal) => ({ goalId: goal.goalId, title: goal.title })),
        ...own.goals.map((title) => ({ goalId: null, title })),
      ],
    });
  }
  return { error: "", updates };
}
