// Rules for a therapy's goal list. This file has no imports at all: the seed uses it inside the
// production image, which copies only a few source files.

export const GOAL_TITLE_MAX = 200;

// Two titles are the same goal when they match once case, punctuation and spacing are ignored,
// so "Walk  alone" and "walk alone." are refused as a repeat.
export function goalKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function reviewGoalTitle(
  raw: string,
  others: readonly { id: string; title: string; titleKey: string }[],
  selfId?: string,
): { error: string; title: string; titleKey: string } {
  const title = raw.trim().replace(/\s+/g, " ");
  if (!title) {
    return { error: "Enter the goal.", title, titleKey: "" };
  }
  if (title.length > GOAL_TITLE_MAX) {
    return { error: `Use ${GOAL_TITLE_MAX} characters or fewer for the goal.`, title, titleKey: "" };
  }
  const key = goalKey(title);
  if (key === "") {
    return { error: "The goal needs at least one letter or number.", title, titleKey: "" };
  }
  const clash = others.find((other) => other.id !== selfId && other.titleKey === key);
  if (clash) {
    return { error: `This therapy already has the goal "${clash.title}".`, title, titleKey: "" };
  }
  return { error: "", title, titleKey: key };
}

export function reviewGoalTherapy(takesGoals: boolean, therapyName: string): string {
  return takesGoals ? "" : `${therapyName} does not take goals.`;
}

// A goal that a plan has used is kept, so the plan still reads correctly. An unused goal can go.
export function reviewGoalDelete(planSessionCount: number): string {
  if (planSessionCount === 0) {
    return "";
  }
  return `This goal is in ${usageLabel(planSessionCount)}. Deactivate it instead.`;
}

export function usageLabel(planSessionCount: number): string {
  if (planSessionCount === 0) {
    return "No plans";
  }
  return planSessionCount === 1 ? "1 plan session" : `${planSessionCount} plan sessions`;
}
