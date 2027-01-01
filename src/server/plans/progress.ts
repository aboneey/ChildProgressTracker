// Progress on a monthly plan's goals: the percent steps, the status each percent gives, and the plan's summary.
// Status is derived from the percent. The thresholds are configuration (stored as a setting), with these
// defaults until an administrator changes them. No database or framework imports, so the rules can be tested
// on their own.

export const PROGRESS_STEP = 10;
export const PROGRESS_THRESHOLDS_KEY = "plan.progressThresholds";

export type GoalStatus = "ACHIEVED" | "IN_PROGRESS" | "WITH_SUPPORT";

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  ACHIEVED: "Achieved",
  IN_PROGRESS: "In Progress",
  WITH_SUPPORT: "With Support",
};

// A goal is Achieved from achievedFrom, In Progress from inProgressFrom up to achievedFrom, and With Support below.
export type ProgressThresholds = { achievedFrom: number; inProgressFrom: number };

export const DEFAULT_PROGRESS_THRESHOLDS: ProgressThresholds = { achievedFrom: 100, inProgressFrom: 50 };

// The percent after one press of the +10% or -10% button, kept between 0 and 100.
export function stepPercent(current: number, delta: -10 | 10): number {
  return Math.min(100, Math.max(0, current + delta));
}

// The percent to record for a goal. A goal that started the month at 0% and is put back to 0% is as it was before
// any progress was entered, so it is not reported (null). From a higher baseline, 0% is a real result and is kept.
export function recordedPercent(percent: number | null, baselinePercent: number): number | null {
  return percent === 0 && baselinePercent === 0 ? null : percent;
}

// When a goal was last saved, for example "29 Dec 2026, 6:51 pm", in the centre's time zone. Written on the server
// for both the page and each save, so the time reads the same on every device.
export function savedTimeLabel(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(at);
}

// A percent the plan can hold: a whole number from 0 to 100 in steps of 10.
export function isProgressStep(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 100 && value % PROGRESS_STEP === 0;
}

function isThreshold(value: unknown): value is number {
  return typeof value === "number" && isProgressStep(value);
}

// Reads the thresholds stored as JSON. A missing or invalid value gives the defaults, so a bad setting never stops
// a plan from opening. An invalid value must be corrected by an administrator; the admin screen will show it.
export function thresholdsFrom(raw: string | null): ProgressThresholds {
  if (raw === null) {
    return DEFAULT_PROGRESS_THRESHOLDS;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_PROGRESS_THRESHOLDS;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return DEFAULT_PROGRESS_THRESHOLDS;
  }
  const { achievedFrom, inProgressFrom } = parsed as Record<string, unknown>;
  if (
    !isThreshold(achievedFrom) ||
    !isThreshold(inProgressFrom) ||
    inProgressFrom < PROGRESS_STEP ||
    inProgressFrom > achievedFrom
  ) {
    return DEFAULT_PROGRESS_THRESHOLDS;
  }
  return { achievedFrom, inProgressFrom };
}

// The status for a reported percent, or null when the goal has not been reported.
export function goalStatusFor(percent: number | null, thresholds: ProgressThresholds): GoalStatus | null {
  if (percent === null) {
    return null;
  }
  if (percent >= thresholds.achievedFrom) {
    return "ACHIEVED";
  }
  if (percent >= thresholds.inProgressFrom) {
    return "IN_PROGRESS";
  }
  return "WITH_SUPPORT";
}

// The plan's summary: the mean of the reported goals (unreported goals are left out), and how many goals have
// reached the Achieved threshold. The average is null while no goal has been reported.
export function planProgress(
  goals: readonly { percent: number | null }[],
  thresholds: ProgressThresholds,
): { reported: number; total: number; average: number | null; achieved: number } {
  const reported = goals.flatMap((goal) => (goal.percent === null ? [] : [goal.percent]));
  const average =
    reported.length === 0 ? null : Math.round(reported.reduce((sum, percent) => sum + percent, 0) / reported.length);
  return {
    reported: reported.length,
    total: goals.length,
    average,
    achieved: reported.filter((percent) => percent >= thresholds.achievedFrom).length,
  };
}
