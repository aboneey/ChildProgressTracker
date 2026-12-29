// Month-end rollover: what happens to each goal when a month is locked and the next month's draft is opened.
// Goals below the Achieved threshold carry forward, with the month's percent as the new baseline. Achieved
// goals graduate, unless the specialist keeps them. A goal that was never reported is not treated as 0%: it
// carries forward with the baseline it already had. No database or framework imports, so the rules can be
// tested on their own.

import { goalKey } from "@/server/goals/rules";
import { goalStatusFor, type GoalStatus, type ProgressThresholds } from "./progress";
import type { PlanState } from "./states";

export type RolloverGoal = {
  id: string;
  therapyId: string;
  goalId: string | null;
  title: string;
  baselinePercent: number;
  percent: number | null;
};

export type CatalogueGoal = { id: string; therapyId: string; title: string; active: boolean; sortOrder: number };

// "service-ended": the child is no longer enrolled for the goal's service, so the goal stays in the locked month.
export type RolloverOutcome = "carry" | "graduate" | "service-ended";

export type RolloverRow = {
  goal: RolloverGoal;
  status: GoalStatus | null;
  outcome: RolloverOutcome;
  /** The baseline the goal takes into the next month, if it goes. */
  nextBaseline: number;
};

export type Suggestion = { goalId: string; therapyId: string; title: string; after: string };

export function rolloverRows(
  goals: readonly RolloverGoal[],
  thresholds: ProgressThresholds,
  enrolledTherapyIds: readonly string[],
): RolloverRow[] {
  return goals.map((goal) => {
    const status = goalStatusFor(goal.percent, thresholds);
    const outcome = !enrolledTherapyIds.includes(goal.therapyId)
      ? "service-ended"
      : status === "ACHIEVED"
        ? "graduate"
        : "carry";
    return { goal, status, outcome, nextBaseline: goal.percent ?? goal.baselinePercent };
  });
}

// For each graduated catalogue goal, the next active goal in that service's catalogue order. Goals already in
// the plan, or achieved in an earlier month, are passed over.
export function nextStepSuggestions(
  rows: readonly RolloverRow[],
  catalogue: readonly CatalogueGoal[],
  alreadyAchievedGoalIds: readonly string[],
): Suggestion[] {
  const used = new Set([
    ...alreadyAchievedGoalIds,
    ...rows.flatMap((row) => (row.goal.goalId ? [row.goal.goalId] : [])),
  ]);
  const ordered = [...catalogue].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
  const suggestions: Suggestion[] = [];
  for (const row of rows) {
    if (row.outcome !== "graduate" || row.goal.goalId === null) {
      continue;
    }
    const list = ordered.filter((goal) => goal.therapyId === row.goal.therapyId);
    const position = list.findIndex((goal) => goal.id === row.goal.goalId);
    const next = position < 0 ? undefined : list.slice(position + 1).find((goal) => goal.active && !used.has(goal.id));
    if (next) {
      used.add(next.id);
      suggestions.push({ goalId: next.id, therapyId: next.therapyId, title: next.title, after: row.goal.title });
    }
  }
  return suggestions;
}

export type NextGoal = { therapyId: string; goalId: string | null; title: string; baselinePercent: number };

// The goals the next month starts with: carried goals, graduated goals the specialist keeps, and the
// suggestions they accept. Ids that are not on offer are ignored.
export function nextMonthGoals(
  rows: readonly RolloverRow[],
  suggestions: readonly Suggestion[],
  keepIds: readonly string[],
  addGoalIds: readonly string[],
): NextGoal[] {
  const kept = rows
    .filter((row) => row.outcome === "carry" || (row.outcome === "graduate" && keepIds.includes(row.goal.id)))
    .map((row) => ({
      therapyId: row.goal.therapyId,
      goalId: row.goal.goalId,
      title: row.goal.title,
      baselinePercent: row.nextBaseline,
    }));
  const added = suggestions
    .filter((suggestion) => addGoalIds.includes(suggestion.goalId))
    .map((suggestion) => ({
      therapyId: suggestion.therapyId,
      goalId: suggestion.goalId,
      title: suggestion.title,
      baselinePercent: 0,
    }));
  return [...kept, ...added];
}

// Two goals are the same goal of a plan when they share a catalogue entry or, for typed goals, a title.
export function sameGoal(
  a: { therapyId: string; goalId: string | null; title: string },
  b: { therapyId: string; goalId: string | null; title: string },
): boolean {
  if (a.therapyId !== b.therapyId) {
    return false;
  }
  if (a.goalId !== null || b.goalId !== null) {
    return a.goalId === b.goalId;
  }
  return goalKey(a.title) === goalKey(b.title);
}

// The month the goals go to: the month after this one, or the current month when rollover is overdue by more.
export function rolloverTarget(monthStart: string, currentMonth: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return next > currentMonth ? next : currentMonth;
}

// Why a month cannot be finalised now, or "" when it can.
export function reviewRollover(status: PlanState, monthStart: string, currentMonth: string): string {
  if (monthStart > currentMonth) {
    return "This month has not started yet, so it cannot be finalised.";
  }
  switch (status) {
    case "ACTIVE":
      return "";
    case "PAUSED":
      return "This plan is paused. Resume it before finalising the month.";
    case "DRAFT":
      return "Only an active plan can be finalised. Activate this plan first.";
    case "LOCKED":
      return "This month is already locked.";
  }
}

// What the specialist saw when they opened the review. If it no longer matches, the month is not locked.
export function rolloverFingerprint(goals: readonly { id: string; percent: number | null }[]): string {
  return goals
    .map((goal) => `${goal.id}:${goal.percent ?? "-"}`)
    .sort()
    .join("|");
}
