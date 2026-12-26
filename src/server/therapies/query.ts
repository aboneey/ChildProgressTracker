import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type TherapyRow = {
  id: string;
  name: string;
  code: string | null;
  shortName: string | null;
  kind: string;
  takesGoals: boolean;
  active: boolean;
  isOther: boolean;
  sortOrder: number;
  childCount: number;
};

type Reader = Pick<Prisma.TransactionClient, "childTherapyEnrollment">;

// How many children are enrolled for this therapy. This is the only place the therapy screens
// count children. Once goals exist, a therapy with goals must also count as in use.
export async function countChildrenUsingTherapy(client: Reader, therapyId: string): Promise<number> {
  return client.childTherapyEnrollment.count({ where: { therapyId } });
}

// The services offered in the children list's service filter, active and deactivated alike, because a
// child can still be enrolled in a deactivated service.
export async function therapyFilterOptions(): Promise<{ id: string; name: string; active: boolean }[]> {
  return prisma.therapy.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, active: true },
  });
}

export async function listTherapies(): Promise<TherapyRow[]> {
  const rows = await prisma.therapy.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      code: true,
      shortName: true,
      kind: true,
      takesGoals: true,
      active: true,
      isOther: true,
      sortOrder: true,
    },
  });
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      childCount: await countChildrenUsingTherapy(prisma, row.id),
    })),
  );
}
