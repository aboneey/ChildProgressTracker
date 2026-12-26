// The branch a user works in. Therapists work in exactly one branch, so the administrator must choose
// one. Specialists and administrators work across branches and have none. No database or framework
// imports, so the rule can be tested on its own.

export const THERAPIST_ROLE = "STAFF";

export type BranchOption = { id: string; name: string; active: boolean };

// Returns the branch to store for an account with this role. A therapist needs an active branch,
// or the branch they already have if it has since been deactivated, so that editing their role or
// name never fails for an unrelated reason. Other roles store no branch.
export function reviewUserBranch(
  role: string,
  branchId: string,
  branches: readonly BranchOption[],
  currentBranchId: string | null,
): { error: string; branchId: string | null } {
  if (role !== THERAPIST_ROLE) {
    return { error: "", branchId: null };
  }
  const id = branchId.trim();
  if (!id) {
    return { error: "Choose the branch this therapist works in.", branchId: null };
  }
  const branch = branches.find((candidate) => candidate.id === id);
  if (!branch) {
    return { error: "Choose a branch from the list.", branchId: null };
  }
  if (!branch.active && id !== currentBranchId) {
    return { error: `${branch.name} is deactivated. Choose an active branch.`, branchId: null };
  }
  return { error: "", branchId: id };
}
