"use server";

import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit/log";
import { finishWrite, formText, SERIALIZABLE, type WriteResult } from "@/server/catalogues/flow";
import { reviewGoalDelete, reviewGoalTherapy, reviewGoalTitle } from "./rules";

// Only administrators manage the goal lists. Every action checks the role itself.

function goalsPath(therapyId: string): string {
  return `/admin/therapies/${encodeURIComponent(therapyId)}/goals`;
}

const DUPLICATE = "This therapy already has that goal.";
const NOT_FOUND = "That goal was not found. It may have been deleted.";

export async function createGoal(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const therapyId = formText(formData, "therapyId");
  const rawTitle = formText(formData, "title");

  await finishWrite(
    goalsPath(therapyId),
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const therapy = await tx.therapy.findUnique({
          where: { id: therapyId },
          select: { name: true, takesGoals: true },
        });
        if (!therapy) {
          return { error: "That therapy was not found." };
        }
        const refusal = reviewGoalTherapy(therapy.takesGoals, therapy.name);
        if (refusal) {
          return { error: refusal };
        }
        const others = await tx.therapyGoal.findMany({
          where: { therapyId },
          select: { id: true, title: true, titleKey: true },
        });
        const reviewed = reviewGoalTitle(rawTitle, others);
        if (reviewed.error) {
          return { error: reviewed.error };
        }
        const last = await tx.therapyGoal.aggregate({
          where: { therapyId },
          _max: { sortOrder: true },
        });
        const created = await tx.therapyGoal.create({
          data: {
            therapyId,
            title: reviewed.title,
            titleKey: reviewed.titleKey,
            sortOrder: (last._max.sortOrder ?? 0) + 10,
          },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "goal.create",
          entityType: "TherapyGoal",
          entityId: created.id,
          after: { title: reviewed.title, therapyId, active: true },
        });
        return { notice: `Added ${reviewed.title}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function updateGoal(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const rawTitle = formText(formData, "title");

  const owner = await prisma.therapyGoal.findUnique({ where: { id }, select: { therapyId: true } });
  const base = goalsPath(owner?.therapyId ?? "");

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.therapyGoal.findUnique({ where: { id }, select: { therapyId: true, title: true } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const others = await tx.therapyGoal.findMany({
          where: { therapyId: target.therapyId },
          select: { id: true, title: true, titleKey: true },
        });
        const reviewed = reviewGoalTitle(rawTitle, others, id);
        if (reviewed.error) {
          return { error: reviewed.error };
        }
        // Plans keep their own copy of the wording, so an edit here does not change a plan.
        await tx.therapyGoal.update({
          where: { id },
          data: { title: reviewed.title, titleKey: reviewed.titleKey },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "goal.update",
          entityType: "TherapyGoal",
          entityId: id,
          before: { title: target.title },
          after: { title: reviewed.title },
        });
        return { notice: `Saved ${reviewed.title}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function setGoalActive(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const active = formText(formData, "active") === "true";

  const owner = await prisma.therapyGoal.findUnique({ where: { id }, select: { therapyId: true } });
  const base = goalsPath(owner?.therapyId ?? "");

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.therapyGoal.findUnique({ where: { id }, select: { title: true, active: true } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        await tx.therapyGoal.update({ where: { id }, data: { active } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: active ? "goal.activate" : "goal.deactivate",
          entityType: "TherapyGoal",
          entityId: id,
          before: { active: target.active },
          after: { active },
        });
        return { notice: active ? `${target.title} is on the list.` : `${target.title} is retired.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function deleteGoal(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");

  const owner = await prisma.therapyGoal.findUnique({ where: { id }, select: { therapyId: true } });
  const base = goalsPath(owner?.therapyId ?? "");

  await finishWrite(
    base,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.therapyGoal.findUnique({
          where: { id },
          select: { title: true, active: true, _count: { select: { planGoals: true } } },
        });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const refusal = reviewGoalDelete(target._count.planGoals);
        if (refusal) {
          return { error: refusal };
        }
        await tx.therapyGoal.delete({ where: { id } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "goal.delete",
          entityType: "TherapyGoal",
          entityId: id,
          before: { title: target.title, active: target.active },
        });
        return { notice: `Deleted ${target.title}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}
