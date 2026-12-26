import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type BranchRow = {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  childCount: number;
};

type Reader = Pick<Prisma.TransactionClient, "branch" | "child">;

// How many children belong to a branch. This is the only place the branch screen counts
// children, and the delete rule reads the same number. The foreign key from Child to Branch is
// ON DELETE RESTRICT, so the database also refuses to delete a branch that children still use.
export async function countChildrenInBranch(client: Reader, branchId: string): Promise<number> {
  return client.child.count({ where: { branchId } });
}

export async function listBranches(): Promise<BranchRow[]> {
  const branches = await prisma.branch.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, active: true, sortOrder: true },
  });
  return Promise.all(
    branches.map(async (branch) => ({
      ...branch,
      childCount: await countChildrenInBranch(prisma, branch.id),
    })),
  );
}
