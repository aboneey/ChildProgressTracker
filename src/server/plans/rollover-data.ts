// Reads everything the rollover review and the rollover itself need, so both work from the same rules.

import type { Prisma } from "@prisma/client";
import { readProgressThresholds } from "./progress-config";
import { recordedPercent } from "./progress";
import { nextStepSuggestions, rolloverRows, type RolloverGoal } from "./rollover";

export async function loadRollover(client: Prisma.TransactionClient, planId: string) {
  const plan = await client.monthlyPlan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      childId: true,
      month: true,
      status: true,
      child: {
        select: {
          specialistId: true,
          status: true,
          therapies: { select: { therapyId: true, therapy: { select: { name: true, sortOrder: true } } } },
        },
      },
      sessions: {
        orderBy: { sortOrder: "asc" },
        select: {
          therapyId: true,
          therapistId: true,
          therapy: { select: { name: true } },
          goals: {
            orderBy: { sortOrder: "asc" },
            select: { id: true, goalId: true, title: true, baselinePercent: true, progressPercent: true },
          },
        },
      },
    },
  });
  if (!plan) {
    return null;
  }
  const thresholds = await readProgressThresholds(client);
  const goals: RolloverGoal[] = plan.sessions.flatMap((session) =>
    session.goals.map((goal) => ({
      id: goal.id,
      therapyId: session.therapyId,
      goalId: goal.goalId,
      title: goal.title,
      baselinePercent: goal.baselinePercent,
      percent: recordedPercent(goal.progressPercent, goal.baselinePercent),
    })),
  );
  const enrolled = plan.child.therapies.map((enrolment) => enrolment.therapyId);
  const rows = rolloverRows(goals, thresholds, enrolled);
  const catalogue = await client.therapyGoal.findMany({
    where: { therapyId: { in: enrolled } },
    select: { id: true, therapyId: true, title: true, active: true, sortOrder: true },
  });
  const achievedEarlier = await client.planSessionGoal.findMany({
    where: {
      goalId: { not: null },
      progressPercent: { gte: thresholds.achievedFrom },
      plan: { childId: plan.childId, month: { lt: plan.month } },
    },
    select: { goalId: true },
  });
  const suggestions = nextStepSuggestions(
    rows,
    catalogue,
    achievedEarlier.flatMap((goal) => (goal.goalId ? [goal.goalId] : [])),
  );
  return { plan, goals, rows, suggestions };
}
