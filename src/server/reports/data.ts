// Reads a locked month for its report. Used by the page, the PDF and the actions, so all of them apply the same
// ownership rule: only the child's own specialist.

import type { Prisma } from "@prisma/client";
import { getAppTimezone } from "@/lib/env";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { readProgressThresholds } from "@/server/plans/progress-config";
import type { AiContext } from "./ai-request";
import { buildSource, type ReportSource } from "./source";
import type { NextGoals } from "./text";

export type LockedPlan = {
  id: string;
  childId: string;
  /** YYYY-MM */
  month: string;
  source: ReportSource;
  nextGoals: NextGoals;
  /** What the AI request needs to decide which wording may be sent. Never sent itself. */
  ai: AiContext;
  /** The specialist's notes of the month, by service. For the specialist only; never part of the report. */
  notes: ReadonlyMap<string, { title: string; note: string }[]>;
};

export async function loadLockedPlan(
  client: Prisma.TransactionClient,
  where: { specialistId: string } & ({ planId: string } | { childId: string; month: string }),
): Promise<LockedPlan | null> {
  const plan = await client.monthlyPlan.findFirst({
    where: {
      ...("planId" in where
        ? { id: where.planId }
        : { childId: where.childId, month: new Date(`${where.month}-01T00:00:00.000Z`) }),
      status: "LOCKED",
      child: { specialistId: where.specialistId },
    },
    select: {
      id: true,
      childId: true,
      month: true,
      lockedAt: true,
      child: {
        select: {
          name: true,
          code: true,
          fatherName: true,
          motherName: true,
          dateOfBirth: true,
          branch: { select: { name: true } },
          specialist: { select: { name: true } },
        },
      },
      sessions: {
        orderBy: [{ sortOrder: "asc" }, { therapy: { name: "asc" } }],
        select: {
          therapyId: true,
          therapy: { select: { name: true } },
          goals: {
            orderBy: { sortOrder: "asc" },
            select: { goalId: true, title: true, baselinePercent: true, progressPercent: true, progressNote: true },
          },
        },
      },
    },
  });
  if (!plan) {
    return null;
  }
  const next = await client.monthlyPlan.findFirst({
    where: { childId: plan.childId, month: { gt: plan.month } },
    orderBy: { month: "asc" },
    select: {
      sessions: {
        select: { therapyId: true, goals: { orderBy: { sortOrder: "asc" }, select: { goalId: true, title: true } } },
      },
    },
  });
  const monthStart = plan.month.toISOString().slice(0, 10);
  const source = buildSource(
    {
      month: monthStart,
      childName: plan.child.name,
      admissionNo: plan.child.code,
      // The age when the month was finished, so it reads the same whenever the report is opened.
      age: ageLabel(
        plan.child.dateOfBirth.toISOString().slice(0, 10),
        plan.lockedAt ? calendarDate(plan.lockedAt, getAppTimezone()) : monthStart,
      ),
      branch: plan.child.branch.name,
      specialist: plan.child.specialist.name,
      services: plan.sessions.map((session) => ({
        therapyId: session.therapyId,
        name: session.therapy.name,
        goals: session.goals.map((goal) => ({
          title: goal.title,
          baseline: goal.baselinePercent,
          percent: goal.progressPercent,
        })),
      })),
    },
    await readProgressThresholds(client),
  );
  return {
    id: plan.id,
    childId: plan.childId,
    month: monthStart.slice(0, 7),
    source,
    nextGoals: new Map(
      (next?.sessions ?? []).map((session) => [session.therapyId, session.goals.map((goal) => goal.title)]),
    ),
    ai: {
      typed: new Map(plan.sessions.map((session) => [session.therapyId, session.goals.map((goal) => goal.goalId === null)])),
      next: new Map(
        (next?.sessions ?? []).map((session) => [
          session.therapyId,
          session.goals.map((goal) => ({ title: goal.title, typed: goal.goalId === null })),
        ]),
      ),
      identifiers: [plan.child.name, plan.child.fatherName ?? "", plan.child.motherName ?? "", plan.child.code],
    },
    notes: new Map(
      plan.sessions.map((session) => [
        session.therapyId,
        session.goals.flatMap((goal) => (goal.progressNote ? [{ title: goal.title, note: goal.progressNote }] : [])),
      ]),
    ),
  };
}
