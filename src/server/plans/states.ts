// Plan states, the directory's row states and actions, and the KPI counts (decisions D1, D10, D11).
// No database or framework imports, so every rule can be tested on its own.
//
//   DRAFT   being prepared; not approved for the month
//   ACTIVE  approved for the month
//   PAUSED  set by the child's specialist; no new plan opens while paused
//   LOCKED  finished at month-end rollover; read-only
//
// "Rollover due" is not stored. It is derived: the child is active, has no plan this month, and had
// an approved or paused plan last month.

export type PlanState = "DRAFT" | "ACTIVE" | "PAUSED" | "LOCKED";

export type DirectoryState = "inactive" | "draft" | "active" | "paused" | "locked" | "rollover-due" | "none";
export type DirectoryAction = "view-profile" | "setup-plan" | "open-plan" | "review";

export function directoryState(input: {
  childActive: boolean;
  currentPlan: PlanState | null;
  previousPlan: PlanState | null;
}): DirectoryState {
  if (!input.childActive) {
    return "inactive";
  }
  switch (input.currentPlan) {
    case "ACTIVE":
      return "active";
    case "PAUSED":
      return "paused";
    case "DRAFT":
      return "draft";
    case "LOCKED":
      return "locked";
    case null:
      return input.previousPlan === "ACTIVE" || input.previousPlan === "PAUSED" ? "rollover-due" : "none";
  }
}

// What the row's action button does. A paused plan can still be opened, because the specialist
// resumes it from there.
export function directoryAction(state: DirectoryState): DirectoryAction {
  switch (state) {
    case "inactive":
      return "view-profile";
    case "draft":
    case "none":
      return "setup-plan";
    case "active":
    case "paused":
    case "locked":
      return "open-plan";
    case "rollover-due":
      return "review";
  }
}

// The four cards at the top of the directory (decision D10).
export function directoryKpis(states: readonly DirectoryState[]): {
  totalActive: number;
  activePlans: number;
  drafts: number;
  rolloverDue: number;
} {
  return {
    totalActive: states.filter((state) => state !== "inactive").length,
    activePlans: states.filter((state) => state === "active").length,
    drafts: states.filter((state) => state === "draft").length,
    rolloverDue: states.filter((state) => state === "rollover-due").length,
  };
}

export const LOCKED_MESSAGE = "This month is locked, so it can no longer be changed.";

// An approved plan (active or paused) is locked: its sessions, therapists and goals cannot be
// changed. Only a draft can be edited. (Revising an approved plan is not built yet.)
export function reviewPlanEditable(status: PlanState): string {
  if (status === "LOCKED") {
    return LOCKED_MESSAGE;
  }
  return status === "DRAFT" ? "" : "This plan is approved and locked, so it cannot be changed.";
}

export type PlanAction = "approve" | "pause" | "resume";

// Activation needs a therapist for every enrolled service. The message names the services that have none.
export function missingTherapistMessage(serviceNames: readonly string[]): string {
  return `Activation needs a therapist for every enrolled service. Not set: ${serviceNames.join(", ")}. Choose a therapist for each one, save the draft, then activate.`;
}

export function reviewPlanTransition(
  current: PlanState,
  action: PlanAction,
  servicesWithoutTherapist: readonly string[],
): { error: string; next: PlanState | null } {
  const refuse = (error: string) => ({ error, next: null });
  if (current === "LOCKED") {
    return refuse(LOCKED_MESSAGE);
  }
  switch (action) {
    case "approve":
      if (current === "ACTIVE") {
        return refuse("This plan is already active.");
      }
      if (current === "PAUSED") {
        return refuse("This plan is paused. Resume it instead of activating it again.");
      }
      if (servicesWithoutTherapist.length > 0) {
        return refuse(missingTherapistMessage(servicesWithoutTherapist));
      }
      return { error: "", next: "ACTIVE" };
    case "pause":
      return current === "ACTIVE" ? { error: "", next: "PAUSED" } : refuse("Only an active plan can be paused.");
    case "resume":
      return current === "PAUSED" ? { error: "", next: "ACTIVE" } : refuse("Only a paused plan can be resumed.");
  }
}
