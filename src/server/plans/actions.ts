"use server";

import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit/log";
import { reviewPlanEditable, reviewPlanTransition, type PlanAction } from "./states";
import { calendarDate } from "@/server/children/profile";
import { goalKey } from "@/server/goals/rules";
import { finishWrite, formText, SERIALIZABLE, type WriteResult } from "@/server/catalogues/flow";
import {
  monthLabel,
  monthStartOf,
  prefilledTherapist,
  reviewPlanSave,
  type LibraryGoal,
  type SessionInput,
} from "./rules";

// Only a child's own specialist can create or change that child's plan. Administrators and
// therapists have no access to plans. Every action checks this itself, because a server action is
// a separate endpoint and can be called without loading the page.

// A child's plan for one month, addressed as YYYY-MM. Without a month, the child's plans.
function planPath(childId: string, month: string): string {
  return month ? `/children/${childId}/plans/${month}` : `/children/${childId}/plans`;
}

export async function createPlan(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  const childId = formText(formData, "childId");

  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));
  await finishWrite(
    planPath(childId, currentMonth ? currentMonth.slice(0, 7) : ""),
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const child = await tx.child.findFirst({
          where: { id: childId, specialistId: user.id },
          select: {
            id: true,
            therapies: {
              select: { therapyId: true, therapy: { select: { sortOrder: true } } },
            },
          },
        });
        if (!child) {
          return { error: "That child was not found." };
        }

        const monthStart = monthStartOf(calendarDate(new Date(), getAppTimezone()));
        if (!monthStart) {
          return { error: "The date could not be read. Try again." };
        }
        const month = new Date(`${monthStart}T00:00:00.000Z`);

        const existing = await tx.monthlyPlan.findUnique({
          where: { childId_month: { childId, month } },
          select: { id: true },
        });
        if (existing) {
          return { notice: `The plan for ${monthLabel(monthStart)} is already open.` };
        }
        // A month that was never finalised comes first: rollover opens this month with its goals carried forward.
        const unfinished = await tx.monthlyPlan.findFirst({
          where: { childId, month: { lt: month }, status: { in: ["ACTIVE", "PAUSED"] } },
          orderBy: { month: "desc" },
          select: { month: true },
        });
        if (unfinished) {
          return {
            error: `Finalise ${monthLabel(unfinished.month.toISOString().slice(0, 10))} first. That opens this month with its goals carried forward.`,
          };
        }
        if (child.therapies.length === 0) {
          return { error: "Enrol the child for at least one therapy before creating a plan." };
        }

        // One session per enrolled therapy. The therapist is filled in only when there is exactly
        // one to choose from, so the specialist confirms the rest.
        const pairings = await tx.childTherapist.findMany({
          where: { childId },
          select: { therapyId: true, userId: true },
        });
        const plan = await tx.monthlyPlan.create({
          select: { id: true },
          data: {
            childId,
            month,
            createdById: user.id,
            sessions: {
              create: child.therapies.map((enrolment) => ({
                therapyId: enrolment.therapyId,
                therapistId: prefilledTherapist(enrolment.therapyId, pairings),
                sortOrder: enrolment.therapy.sortOrder,
              })),
            },
          },
        });
        await writeAudit(tx, {
          actorId: user.id,
          action: "plan.create",
          entityType: "MonthlyPlan",
          entityId: plan.id,
          childId,
          after: { month: monthStart, status: "DRAFT" },
        });
        return { notice: `Created the plan for ${monthLabel(monthStart)}.` };
      }, SERIALIZABLE),
    "This month's plan already exists.",
  );
}

export async function savePlan(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  const planId = formText(formData, "planId");

  // A plan that is not found, or that belongs to another specialist's child, goes back to the
  // children list. Otherwise the message goes back to that child's plan.
  const owned = await prisma.monthlyPlan.findUnique({
    where: { id: planId },
    select: { childId: true, month: true, child: { select: { specialistId: true } } },
  });
  const base =
    owned && owned.child.specialistId === user.id
      ? planPath(owned.childId, owned.month.toISOString().slice(0, 7))
      : "/children";

  // The form posts one set of fields per session, named by the session id.
  const submitted: SessionInput[] = formData.getAll("sessionId").map((value) => {
    const id = String(value);
    return {
      id,
      therapistId: String(formData.get(`therapist_${id}`) ?? ""),

      goalIds: formData.getAll(`goal_${id}`).map(String),
      customGoals: String(formData.get(`custom_${id}`) ?? ""),
    };
  });

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const plan = await tx.monthlyPlan.findUnique({
          where: { id: planId },
          select: {
            id: true,
            childId: true,
            status: true,
            child: { select: { specialistId: true } },
            sessions: {
              select: {
                id: true,
                therapyId: true,
                goals: { select: { goalId: true, title: true, baselinePercent: true } },
              },
            },
          },
        });
        if (!plan || plan.child.specialistId !== user.id) {
          return { error: "That plan was not found." };
        }
        const locked = reviewPlanEditable(plan.status);
        if (locked) {
          return { error: locked };
        }

        const therapyIds = [...new Set(plan.sessions.map((session) => session.therapyId))];
        const pairings = await tx.childTherapist.findMany({
          where: { childId: plan.childId },
          select: { therapyId: true, userId: true },
        });
        const library: LibraryGoal[] = therapyIds.length
          ? await tx.therapyGoal.findMany({
              where: {
                therapyId: { in: therapyIds },
                OR: [{ active: true }, { planGoals: { some: { planId: plan.id } } }],
              },
              select: { id: true, therapyId: true, title: true, active: true },
            })
          : [];

        const reviewed = reviewPlanSave(
          submitted,
          plan.sessions.map((session) => ({
            id: session.id,
            therapyId: session.therapyId,
            placedGoalIds: session.goals.flatMap((goal) => (goal.goalId ? [goal.goalId] : [])),
          })),
          pairings,
          library,
        );
        if (reviewed.error) {
          return { error: reviewed.error };
        }

        // Goals are written again below, so the baselines carried in by rollover are looked up first.
        const before = plan.sessions.flatMap((session) =>
          session.goals.map((goal) => ({ ...goal, sessionId: session.id })),
        );
        const baselineOf = (sessionId: string, goal: { goalId: string | null; title: string }): number =>
          before.find((row) =>
            goal.goalId
              ? row.goalId === goal.goalId
              : row.goalId === null && row.sessionId === sessionId && goalKey(row.title) === goalKey(goal.title),
          )?.baselinePercent ?? 0;

        // Clear every goal in the plan first, so a goal can move between sessions in one save.
        await tx.planSessionGoal.deleteMany({ where: { planId: plan.id } });
        for (const update of reviewed.updates) {
          await tx.planSession.update({
            where: { id: update.id },
            data: { therapistId: update.therapistId },
          });
          if (update.goals.length > 0) {
            await tx.planSessionGoal.createMany({
              data: update.goals.map((goal, index) => ({
                planId: plan.id,
                sessionId: update.id,
                goalId: goal.goalId,
                title: goal.title,
                baselinePercent: baselineOf(update.id, goal),
                sortOrder: (index + 1) * 10,
              })),
            });
          }
        }
        await writeAudit(tx, {
          actorId: user.id,
          action: "plan.save",
          entityType: "MonthlyPlan",
          entityId: plan.id,
          childId: plan.childId,
          before: { goals: before.map((goal) => goal.title).join(" | ") },
          after: { goals: reviewed.updates.flatMap((update) => update.goals.map((goal) => goal.title)).join(" | ") },
        });
        return { notice: "Plan saved." };
      }, SERIALIZABLE),
    "The plan has changed. Reload the page and try again.",
  );
}

const PLAN_MESSAGES: Record<PlanAction, string> = {
  approve: "Plan activated for the month.",
  pause: "Plan paused. No new plan opens while it is paused.",
  resume: "Plan resumed.",
};

const AUDIT_ACTIONS: Record<PlanAction, string> = {
  approve: "plan.activate",
  pause: "plan.pause",
  resume: "plan.resume",
};

// Only the child's own specialist can change a plan's status. Ownership is checked again inside the
// transaction, so a status change cannot slip in after the page was loaded.
async function changePlanStatus(specialistId: string, formData: FormData, action: PlanAction): Promise<void> {
  const planId = formText(formData, "planId");

  const owned = await prisma.monthlyPlan.findUnique({
    where: { id: planId },
    select: { childId: true, month: true, child: { select: { specialistId: true } } },
  });
  const base =
    owned && owned.child.specialistId === specialistId
      ? planPath(owned.childId, owned.month.toISOString().slice(0, 7))
      : "/children";

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const plan = await tx.monthlyPlan.findUnique({
          where: { id: planId },
          select: {
            status: true,
            childId: true,
            child: { select: { specialistId: true } },
            sessions: { select: { therapistId: true, therapy: { select: { name: true } } } },
          },
        });
        if (!plan || plan.child.specialistId !== specialistId) {
          return { error: "That plan was not found." };
        }
        const servicesWithoutTherapist = plan.sessions
          .filter((session) => !session.therapistId)
          .map((session) => session.therapy.name);
        const transition = reviewPlanTransition(plan.status, action, servicesWithoutTherapist);
        if (transition.error || transition.next === null) {
          return { error: transition.error };
        }
        await tx.monthlyPlan.update({
          where: { id: planId },
          data:
            action === "approve"
              ? { status: transition.next, approvedById: specialistId, approvedAt: new Date() }
              : { status: transition.next },
        });
        await writeAudit(tx, {
          actorId: specialistId,
          action: AUDIT_ACTIONS[action],
          entityType: "MonthlyPlan",
          entityId: planId,
          childId: plan.childId,
          before: { status: plan.status },
          after: { status: transition.next },
        });
        return { notice: PLAN_MESSAGES[action] };
      }, SERIALIZABLE),
    "The plan changed. Reload the page and try again.",
  );
}

export async function approvePlan(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  return changePlanStatus(user.id, formData, "approve");
}

export async function pausePlan(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  return changePlanStatus(user.id, formData, "pause");
}

export async function resumePlan(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  return changePlanStatus(user.id, formData, "resume");
}

// Adds and removes goals on an active plan, until the month is locked. Only the goals that changed are written:
// a goal that stays keeps its baseline and its progress. A removed goal's progress is removed with it.
export async function saveActiveGoals(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  const planId = formText(formData, "planId");

  const owned = await prisma.monthlyPlan.findUnique({
    where: { id: planId },
    select: { childId: true, month: true, child: { select: { specialistId: true } } },
  });
  const base =
    owned && owned.child.specialistId === user.id
      ? planPath(owned.childId, owned.month.toISOString().slice(0, 7))
      : "/children";

  const submitted: SessionInput[] = formData.getAll("sessionId").map((value) => {
    const id = String(value);
    return {
      id,
      therapistId: String(formData.get(`therapist_${id}`) ?? ""),
      goalIds: formData.getAll(`goal_${id}`).map(String),
      customGoals: String(formData.get(`custom_${id}`) ?? ""),
    };
  });

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const plan = await tx.monthlyPlan.findUnique({
          where: { id: planId },
          select: {
            id: true,
            childId: true,
            status: true,
            child: { select: { specialistId: true } },
            sessions: {
              select: {
                id: true,
                therapyId: true,
                goals: { select: { id: true, goalId: true, title: true } },
              },
            },
          },
        });
        if (!plan || plan.child.specialistId !== user.id) {
          return { error: "That plan was not found." };
        }
        if (plan.status !== "ACTIVE") {
          return { error: "Only an active plan can have goals added or removed this way." };
        }

        const therapyIds = [...new Set(plan.sessions.map((session) => session.therapyId))];
        const pairings = await tx.childTherapist.findMany({
          where: { childId: plan.childId },
          select: { therapyId: true, userId: true },
        });
        const library: LibraryGoal[] = therapyIds.length
          ? await tx.therapyGoal.findMany({
              where: {
                therapyId: { in: therapyIds },
                OR: [{ active: true }, { planGoals: { some: { planId: plan.id } } }],
              },
              select: { id: true, therapyId: true, title: true, active: true },
            })
          : [];

        const reviewed = reviewPlanSave(
          submitted,
          plan.sessions.map((session) => ({
            id: session.id,
            therapyId: session.therapyId,
            placedGoalIds: session.goals.flatMap((goal) => (goal.goalId ? [goal.goalId] : [])),
          })),
          pairings,
          library,
        );
        if (reviewed.error) {
          return { error: reviewed.error };
        }

        const existing = plan.sessions.flatMap((session) =>
          session.goals.map((goal) => ({ ...goal, sessionId: session.id })),
        );
        const keptCatalogue = new Set(
          reviewed.updates.flatMap((update) => update.goals.flatMap((goal) => (goal.goalId ? [goal.goalId] : []))),
        );
        const removed = existing.filter((goal) => goal.goalId !== null && !keptCatalogue.has(goal.goalId));
        const added: string[] = [];
        const removedTitles = removed.map((goal) => goal.title);
        const toDelete = new Set(removed.map((goal) => goal.id));

        for (const update of reviewed.updates) {
          await tx.planSession.update({ where: { id: update.id }, data: { therapistId: update.therapistId } });
          const unmatchedCustom = existing.filter(
            (goal) => goal.sessionId === update.id && goal.goalId === null && !toDelete.has(goal.id),
          );
          let order = 0;
          for (const goal of update.goals) {
            order += 10;
            if (goal.goalId) {
              const row = existing.find((candidate) => candidate.goalId === goal.goalId);
              if (row) {
                await tx.planSessionGoal.update({
                  where: { id: row.id },
                  data: { sessionId: update.id, sortOrder: order },
                });
              } else {
                await tx.planSessionGoal.create({
                  data: {
                    planId: plan.id,
                    sessionId: update.id,
                    goalId: goal.goalId,
                    title: goal.title,
                    sortOrder: order,
                    baselinePercent: 0,
                  },
                });
                added.push(goal.title);
              }
            } else {
              const index = unmatchedCustom.findIndex((row) => row.title === goal.title);
              if (index >= 0) {
                const [row] = unmatchedCustom.splice(index, 1);
                await tx.planSessionGoal.update({ where: { id: row.id }, data: { sortOrder: order } });
              } else {
                await tx.planSessionGoal.create({
                  data: {
                    planId: plan.id,
                    sessionId: update.id,
                    goalId: null,
                    title: goal.title,
                    sortOrder: order,
                    baselinePercent: 0,
                  },
                });
                added.push(goal.title);
              }
            }
          }
          for (const row of unmatchedCustom) {
            toDelete.add(row.id);
            removedTitles.push(row.title);
          }
        }

        if (toDelete.size > 0) {
          await tx.planSessionGoal.deleteMany({ where: { id: { in: [...toDelete] } } });
        }
        if (added.length > 0 || removedTitles.length > 0) {
          await writeAudit(tx, {
            actorId: user.id,
            action: "plan.goals.change",
            entityType: "MonthlyPlan",
            entityId: plan.id,
            childId: plan.childId,
            after: { added: added.join(" | "), removed: removedTitles.join(" | ") },
          });
        }
        return { notice: "Goals saved." };
      }, SERIALIZABLE),
    "The plan has changed. Reload the page and try again.",
  );
}
