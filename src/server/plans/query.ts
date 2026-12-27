import { prisma } from "@/lib/db";

// The most recent month that has a plan for this child, as YYYY-MM, or null when there is none. The plan entry
// point opens it, so a plan for a later admission month is reachable.
export async function latestPlanMonth(childId: string): Promise<string | null> {
  const plan = await prisma.monthlyPlan.findFirst({
    where: { childId },
    orderBy: { month: "desc" },
    select: { month: true },
  });
  return plan ? plan.month.toISOString().slice(0, 7) : null;
}

// The plan for one child and one month (a date such as "2026-12-01"), with its sessions in order and
// the goals placed in each.
export async function planForChild(childId: string, monthStart: string) {
  return prisma.monthlyPlan.findUnique({
    where: { childId_month: { childId, month: new Date(`${monthStart}T00:00:00.000Z`) } },
    select: {
      id: true,
      status: true,
      sessions: {
        orderBy: [{ sortOrder: "asc" }, { therapy: { name: "asc" } }],
        select: {
          id: true,
          focus: true,
          therapistId: true,
          therapy: { select: { id: true, name: true, code: true } },
          goals: {
            orderBy: { sortOrder: "asc" },
            select: { goalId: true, title: true },
          },
        },
      },
    },
  });
}

// Who works with the child on each therapy, for the therapist choice in each session.
export async function pairingsForChild(childId: string) {
  return prisma.childTherapist.findMany({
    where: { childId },
    orderBy: { user: { name: "asc" } },
    select: {
      therapyId: true,
      userId: true,
      user: { select: { id: true, name: true, active: true } },
    },
  });
}

// The goals a plan can use for these therapies: every active goal, plus any retired goal already in
// this plan (so it is not lost when the plan is saved).
export async function goalsForPlan(therapyIds: readonly string[], planId: string) {
  if (therapyIds.length === 0) {
    return [];
  }
  return prisma.therapyGoal.findMany({
    where: {
      therapyId: { in: [...therapyIds] },
      OR: [{ active: true }, { planGoals: { some: { planId } } }],
    },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: { id: true, therapyId: true, title: true, active: true },
  });
}
