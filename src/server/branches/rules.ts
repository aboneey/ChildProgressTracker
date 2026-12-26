// Rules for the branch list that administrators manage. This file has no database
// or framework imports so every rule can be tested on its own.

export const BRANCH_NAME_MAX = 60;

export type BranchSummary = {
  id: string;
  name: string;
  active: boolean;
};

export function normalizeBranchName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

// Matches the database's unique index on lower(name), so a clash is reported
// politely here before the database has to refuse it.
export function branchNameKey(value: string): string {
  return normalizeBranchName(value).toLowerCase();
}

export function reviewBranchName(
  raw: string,
  others: readonly BranchSummary[],
  selfId?: string,
): { error: string; name: string } {
  const name = normalizeBranchName(raw);
  if (!name) {
    return { error: "Enter a branch name.", name };
  }
  if (name.length > BRANCH_NAME_MAX) {
    return { error: `Use ${BRANCH_NAME_MAX} characters or fewer for the branch name.`, name };
  }
  const key = branchNameKey(name);
  const clash = others.find((branch) => branch.id !== selfId && branchNameKey(branch.name) === key);
  if (clash) {
    return { error: `A branch named "${clash.name}" already exists.`, name };
  }
  return { error: "", name };
}

// Children cannot be enrolled without an active branch, so the last one stays on.
export function reviewDeactivation(
  target: BranchSummary,
  all: readonly BranchSummary[],
): { error: string } {
  if (!target.active) {
    return { error: "" };
  }
  const otherActive = all.filter((branch) => branch.id !== target.id && branch.active).length;
  if (otherActive === 0) {
    return {
      error: "Keep at least one active branch. Add or activate another branch first.",
    };
  }
  return { error: "" };
}

// A branch that children belong to is deactivated, never deleted, so their records
// keep a branch and old reports stay readable.
export function reviewDeletion(
  target: BranchSummary,
  all: readonly BranchSummary[],
  childCount: number,
): { error: string } {
  if (childCount > 0) {
    const noun = childCount === 1 ? "1 child belongs" : `${childCount} children belong`;
    return {
      error: `${noun} to ${target.name}. Deactivate the branch instead of deleting it.`,
    };
  }
  // Same guard as deactivation: deleting the only active branch would leave none.
  return reviewDeactivation(target, all);
}

export { describeUsage } from "@/server/catalogues/rules";

// Every row shows the same three buttons: Edit, Activate or Deactivate, and Delete.
// Buttons that cannot be used right now are disabled, not hidden, so a row keeps the
// same shape whatever its state. The reason is shown on hover.
export type BranchRowState = {
  canToggle: boolean;
  toggleLabel: string;
  toggleReason: string;
  canDelete: boolean;
  deleteReason: string;
};

export function branchRowState(
  target: BranchSummary,
  all: readonly BranchSummary[],
  childCount: number,
): BranchRowState {
  const toggle = reviewDeactivation(target, all).error;
  const remove = reviewDeletion(target, all, childCount).error;
  return {
    canToggle: toggle === "",
    toggleLabel: target.active ? "Deactivate" : "Activate",
    toggleReason: toggle,
    canDelete: remove === "",
    deleteReason: remove,
  };
}
