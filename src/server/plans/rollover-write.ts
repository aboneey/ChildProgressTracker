// Locks a month and opens the next one as a draft. Runs inside the caller's transaction, so either the month
// is locked and the next draft is ready, or nothing has changed.

import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/server/audit/log";
import { loadRollover } from "./rollover-data";
import { nextMonthGoals, reviewRollover, rolloverFingerprint, rolloverTarget, sameGoal } from "./rollover";
import { monthLabel, prefilledTherapist } from "./rules";

export type RolloverInput = {
  specialistId: string;
  planId: string;
  /** Goals as the specialist saw them (rolloverFingerprint). */
  seen: string;
  keepIds: readonly string[];
  addGoalIds: readonly string[];
  currentMonth: string;
};

const NOT_FOUND = "That plan was not found.";

export async function finalizeMonthIn(
  tx: Prisma.TransactionClient,
  input: RolloverInput,
): Promise<{ error: string } | { notice: string; openMonth: string }> {
  // Taking the plan's row first makes a progress save that is under way finish, or wait, before the goals are read.
  const held = await tx.monthlyPlan.updateMany({
    where: { id: input.planId, child: { specialistId: input.specialistId } },
    data: { updatedAt: new Date() },
  });
  const data = held.count === 1 ? await loadRollover(tx, input.planId) : null;
  if (!data || data.plan.child.specialistId !== input.specialistId) {
    return { error: NOT_FOUND };
  }
  const { plan, goals, rows, suggestions } = data;
  const monthStart = plan.month.toISOString().slice(0, 10);
  const refusal = reviewRollover(plan.status, monthStart, input.currentMonth);
  if (refusal) {
    return { error: refusal };
  }
  if (rolloverFingerprint(goals) !== input.seen) {
    return { error: "Progress changed after you opened this review. Check the updated outcomes, then finalise again." };
  }

  await tx.monthlyPlan.update({
    where: { id: plan.id },
    data: { status: "LOCKED", lockedById: input.specialistId, lockedAt: new Date() },
  });
  const graduated = rows.filter((row) => row.outcome === "graduate" && !input.keepIds.includes(row.goal.id)).length;
  const carried = nextMonthGoals(rows, suggestions, input.keepIds, input.addGoalIds);
  await writeAudit(tx, {
    actorId: input.specialistId,
    action: "plan.lock",
    entityType: "MonthlyPlan",
    entityId: plan.id,
    childId: plan.childId,
    before: { status: plan.status },
    after: { status: "LOCKED", graduated, goalsForNextMonth: carried.length },
  });

  const locked = `${monthLabel(monthStart)} is locked.`;
  const sourceMonth = monthStart.slice(0, 7);
  if (plan.child.status !== "ACTIVE") {
    return { notice: `${locked} The child is inactive, so no new plan was opened.`, openMonth: sourceMonth };
  }
  if (plan.child.therapies.length === 0) {
    return { notice: `${locked} The child has no enrolled services, so no new plan was opened.`, openMonth: sourceMonth };
  }

  const target = rolloverTarget(monthStart, input.currentMonth);
  const month = new Date(`${target}T00:00:00.000Z`);
  let next = await tx.monthlyPlan.findUnique({
    where: { childId_month: { childId: plan.childId, month } },
    select: { id: true, status: true },
  });
  if (next && next.status !== "DRAFT") {
    return {
      notice: `${locked} The plan for ${monthLabel(target)} was already activated, so its goals were not changed.`,
      openMonth: target.slice(0, 7),
    };
  }
  if (!next) {
    next = await tx.monthlyPlan.create({
      data: { childId: plan.childId, month, createdById: input.specialistId },
      select: { id: true, status: true },
    });
    await writeAudit(tx, {
      actorId: input.specialistId,
      action: "plan.create",
      entityType: "MonthlyPlan",
      entityId: next.id,
      childId: plan.childId,
      after: { month: target, status: "DRAFT", rolledOverFrom: monthStart },
    });
  }

  // A draft that was already open keeps its own goals. Carried goals are added, and a goal that is in both
  // takes the baseline from the month just locked.
  const pairings = await tx.childTherapist.findMany({
    where: { childId: plan.childId },
    select: { therapyId: true, userId: true },
  });
  const existing = await tx.planSession.findMany({
    where: { planId: next.id },
    select: {
      id: true,
      therapyId: true,
      goals: { select: { id: true, goalId: true, title: true, sortOrder: true } },
    },
  });
  for (const enrolment of plan.child.therapies) {
    const { therapyId } = enrolment;
    const last = plan.sessions.find((session) => session.therapyId === therapyId)?.therapistId ?? null;
    const stillWorking = pairings.some((pairing) => pairing.therapyId === therapyId && pairing.userId === last);
    const found = existing.find((session) => session.therapyId === therapyId);
    const sessionId =
      found?.id ??
      (
        await tx.planSession.create({
          data: {
            planId: next.id,
            therapyId,
            therapistId: stillWorking ? last : prefilledTherapist(therapyId, pairings),
            sortOrder: enrolment.therapy.sortOrder,
          },
          select: { id: true },
        })
      ).id;
    let order = Math.max(0, ...(found?.goals ?? []).map((goal) => goal.sortOrder));
    for (const goal of carried.filter((item) => item.therapyId === therapyId)) {
      const match = found?.goals.find((candidate) => sameGoal({ ...candidate, therapyId }, goal));
      if (match) {
        await tx.planSessionGoal.update({
          where: { id: match.id },
          data: { baselinePercent: goal.baselinePercent },
        });
        continue;
      }
      order += 10;
      await tx.planSessionGoal.create({
        data: {
          planId: next.id,
          sessionId,
          goalId: goal.goalId,
          title: goal.title,
          baselinePercent: goal.baselinePercent,
          sortOrder: order,
        },
      });
    }
  }
  return {
    notice: `${locked} The draft for ${monthLabel(target)} is open with ${carried.length} ${carried.length === 1 ? "goal" : "goals"} from rollover.`,
    openMonth: target.slice(0, 7),
  };
}
