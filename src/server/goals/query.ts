import { prisma } from "@/lib/db";

export type GoalRow = {
  id: string;
  title: string;
  active: boolean;
  planSessionCount: number;
};

export async function therapyForGoals(therapyId: string) {
  return prisma.therapy.findUnique({
    where: { id: therapyId },
    select: { id: true, name: true, takesGoals: true, active: true, isOther: true },
  });
}

// Every goal for a therapy, retired ones included, with how many plan sessions use each.
export async function listGoals(therapyId: string): Promise<GoalRow[]> {
  const rows = await prisma.therapyGoal.findMany({
    where: { therapyId },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      active: true,
      _count: { select: { planGoals: true } },
    },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, planSessionCount: _count.planGoals }));
}
