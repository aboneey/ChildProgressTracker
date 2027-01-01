"use server";

import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { finishWrite, formText, SERIALIZABLE, type WriteResult } from "@/server/catalogues/flow";
import { calendarDate } from "@/server/children/profile";
import { finalizeMonthIn } from "./rollover-write";
import { monthStartOf } from "./rules";

// Locks an active month and opens the next month's draft. Only the child's own specialist can do this.
export async function finalizeMonth(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  const planId = formText(formData, "planId");
  const owned = await prisma.monthlyPlan.findFirst({
    where: { id: planId, child: { specialistId: user.id } },
    select: { childId: true, month: true },
  });
  const plans = owned ? `/children/${owned.childId}/plans` : "/children";
  // On a refusal the person stays on the review. On success they go to the month that is now open.
  let destination = owned ? `${plans}/${owned.month.toISOString().slice(0, 7)}/rollover` : plans;
  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));

  let outcome: WriteResult = { error: "That plan was not found." };
  await finishWrite(
    () => destination,
    async () => {
      if (!owned) {
        return outcome;
      }
      if (!currentMonth) {
        return { error: "The date could not be read. Try again." };
      }
      const result = await prisma.$transaction(
        (tx) =>
          finalizeMonthIn(tx, {
            specialistId: user.id,
            planId,
            seen: formText(formData, "seen"),
            keepIds: formData.getAll("keep").map(String),
            addGoalIds: formData.getAll("add").map(String),
            currentMonth,
          }),
        SERIALIZABLE,
      );
      if ("notice" in result) {
        destination = `${plans}/${result.openMonth}`;
      }
      outcome = result;
      return outcome;
    },
    "The next month's plan was opened at the same time. Try again.",
  );
}
