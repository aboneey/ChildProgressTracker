import { prisma } from "@/lib/db";

// Every month that has a plan for this child, most recent first, with the plan's status. The plan page's month
// dropdown lists these.
export async function planMonthsForChild(childId: string): Promise<{ month: string; status: string }[]> {
  const rows = await prisma.monthlyPlan.findMany({
    where: { childId },
    orderBy: { month: "desc" },
    select: { month: true, status: true },
  });
  return rows.map((row) => ({ month: row.month.toISOString().slice(0, 7), status: row.status }));
}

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

          therapistId: true,
          therapy: { select: { id: true, name: true, code: true } },
          goals: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              goalId: true,
              title: true,
              baselinePercent: true,
              progressPercent: true,
              progressNote: true,
            },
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

// When each goal's progress or note was last saved, by goal id. Read from the audit log, which has an entry for
// every save, including a note without a percent and a goal put back to not reported.
export async function lastSavedByGoal(goalIds: readonly string[]): Promise<Map<string, Date>> {
  if (goalIds.length === 0) {
    return new Map();
  }
  const rows = await prisma.auditLog.groupBy({
    by: ["entityId"],
    where: { entityType: "PlanSessionGoal", entityId: { in: [...goalIds] }, action: "plan.progress" },
    _max: { at: true },
  });
  return new Map(rows.flatMap((row) => (row._max.at ? [[row.entityId, row._max.at] as const] : [])));
}
