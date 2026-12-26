// Rules for administering accounts. The page uses them to decide which buttons are
// available, and the server actions use the same functions to refuse the change.
// No database or framework imports, so every rule can be tested on its own.

import type { Role } from "./roles";

export type AccountSummary = { id: string; role: Role; active: boolean };

export const KEEP_AN_ADMIN = "Keep at least one active administrator. Make another account an administrator first.";
export const CANNOT_DEACTIVATE_SELF = "You cannot deactivate your own account.";
export const OWN_ACCOUNT = "This is your own account.";
export const OWN_PASSWORD = "Change your own password from Change my password on the dashboard.";

export function isLastActiveAdmin(target: AccountSummary, all: readonly AccountSummary[]): boolean {
  if (target.role !== "ADMIN" || !target.active) {
    return false;
  }
  return all.filter((account) => account.role === "ADMIN" && account.active).length === 1;
}

// Returns the reason the change is refused, or "" when it is allowed.
export function reviewDeactivation(
  target: AccountSummary,
  all: readonly AccountSummary[],
  actorId: string,
): string {
  if (target.id === actorId) {
    return CANNOT_DEACTIVATE_SELF;
  }
  if (target.active && isLastActiveAdmin(target, all)) {
    return KEEP_AN_ADMIN;
  }
  return "";
}

export function reviewRoleChange(
  target: AccountSummary,
  all: readonly AccountSummary[],
  nextRole: Role,
): string {
  if (nextRole !== "ADMIN" && isLastActiveAdmin(target, all)) {
    return KEEP_AN_ADMIN;
  }
  return "";
}

export type AccountRowState = {
  canEdit: boolean;
  editReason: string;
  canToggle: boolean;
  toggleLabel: "Activate" | "Deactivate";
  toggleReason: string;
  canResetPassword: boolean;
  resetReason: string;
};

// What each row's buttons can do right now. The page shows the same three buttons on
// every row: Edit, Activate or Deactivate, and Password.
export function accountRowState(
  target: AccountSummary,
  all: readonly AccountSummary[],
  actorId: string,
): AccountRowState {
  const toggleLabel = target.active ? "Deactivate" : "Activate";

  if (target.id === actorId) {
    return {
      canEdit: false,
      editReason: OWN_ACCOUNT,
      canToggle: false,
      toggleLabel,
      toggleReason: OWN_ACCOUNT,
      canResetPassword: false,
      resetReason: OWN_PASSWORD,
    };
  }

  const lastAdmin = isLastActiveAdmin(target, all);
  const deactivation = target.active ? reviewDeactivation(target, all, actorId) : "";
  return {
    canEdit: !lastAdmin,
    editReason: lastAdmin ? KEEP_AN_ADMIN : "",
    canToggle: deactivation === "",
    toggleLabel,
    toggleReason: deactivation,
    canResetPassword: true,
    resetReason: "",
  };
}
