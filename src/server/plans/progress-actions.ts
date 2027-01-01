"use server";

import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { writeAudit } from "@/server/audit/log";
import { requireRole } from "@/server/auth/guards";
import { isProgressStep, recordedPercent, savedTimeLabel } from "./progress";
import { LOCKED_MESSAGE } from "./states";

// Recording progress on an active plan. Each change is saved as it is made (autosave), and each save writes one
// audit entry. Only the child's own specialist records progress, and only while the plan is active.

/** `savedAt` is the time of the save, ready to show. */
export type ProgressSave = { error: string; savedAt: string };

const NOTE_MAX = 1000;

export async function saveGoalProgress(
  planGoalId: string,
  submitted: number | null,
  note: string,
): Promise<ProgressSave> {
  const user = await requireRole(["SPECIALIST"]);
  const refuse = (error: string): ProgressSave => ({ error, savedAt: "" });

  if (submitted !== null && !isProgressStep(submitted)) {
    return refuse("Progress is recorded in steps of 10 from 0% to 100%.");
  }
  const trimmed = note.trim();
  if (trimmed.length > NOTE_MAX) {
    return refuse(`Use ${NOTE_MAX} characters or fewer for the note.`);
  }

  return prisma.$transaction(async (tx): Promise<ProgressSave> => {
    // Takes the plan's row first, so a save and a rollover of the same plan run one after the other.
    await tx.monthlyPlan.updateMany({
      where: { planGoals: { some: { id: planGoalId } }, child: { specialistId: user.id } },
      data: { updatedAt: new Date() },
    });
    const goal = await tx.planSessionGoal.findUnique({
      where: { id: planGoalId },
      select: {
        id: true,
        baselinePercent: true,
        progressPercent: true,
        progressNote: true,
        plan: {
          select: { id: true, status: true, childId: true, child: { select: { specialistId: true } } },
        },
      },
    });
    if (!goal || goal.plan.child.specialistId !== user.id) {
      return refuse("That goal was not found.");
    }
    if (goal.plan.status !== "ACTIVE") {
      return refuse(
        goal.plan.status === "LOCKED"
          ? LOCKED_MESSAGE
          : goal.plan.status === "PAUSED"
          ? "This plan is paused. Progress can be recorded again once it is resumed."
          : "Activate the plan before recording progress.",
      );
    }

    const percent = recordedPercent(submitted, goal.baselinePercent);
    const nextNote = trimmed === "" ? null : trimmed;
    const unchanged = goal.progressPercent === percent && goal.progressNote === nextNote;
    if (!unchanged) {
      await tx.planSessionGoal.update({
        where: { id: goal.id },
        data:
          percent === null
            ? { progressPercent: null, progressNote: nextNote, progressReportedById: null, progressReportedAt: null }
            : { progressPercent: percent, progressNote: nextNote, progressReportedById: user.id, progressReportedAt: new Date() },
      });
      await writeAudit(tx, {
        actorId: user.id,
        action: "plan.progress",
        entityType: "PlanSessionGoal",
        entityId: goal.id,
        childId: goal.plan.childId,
        before: { percent: goal.progressPercent, note: goal.progressNote ?? "" },
        after: { percent, note: nextNote ?? "" },
      });
    }
    return { error: "", savedAt: savedTimeLabel(new Date(), getAppTimezone()) };
  });
}
