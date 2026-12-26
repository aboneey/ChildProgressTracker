// Rules for the branch a child belongs to, and for filtering the children list by branch.
// No database or framework imports, so every rule can be tested on its own.

export type BranchChoice = {
  id: string;
  name: string;
  active: boolean;
};

export const ALL_BRANCHES = "ALL";

// A child belongs to exactly one branch. A new branch must be active. A branch the child
// already belongs to is kept even if it has since been deactivated, so the child is never
// left without one and nothing changes silently.
export function reviewBranchChoice(
  branchId: string,
  branches: readonly BranchChoice[],
  currentBranchId: string,
): { error: string; branchId: string } {
  const id = branchId.trim();
  if (!id) {
    return { error: "Choose the branch the child belongs to.", branchId: "" };
  }
  const branch = branches.find((candidate) => candidate.id === id);
  if (!branch) {
    return { error: "Choose a branch from the list.", branchId: "" };
  }
  if (!branch.active && id !== currentBranchId) {
    return { error: `${branch.name} is deactivated. Choose an active branch.`, branchId: "" };
  }
  return { error: "", branchId: id };
}

// The branch filter on the children list. Anything that is not a known branch id means
// "all branches", so a stale or edited link shows every child rather than an empty list.
export function branchFilterValue(raw: string | undefined, knownIds: readonly string[]): string {
  const value = (raw ?? "").trim();
  return knownIds.includes(value) ? value : ALL_BRANCHES;
}
