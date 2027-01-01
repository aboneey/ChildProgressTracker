// Gives this month's and later plans a session for every enrolled service, so a service added on the proforma
// after a plan was made still reaches it. Sessions are only added. Locked and earlier months stay as they are.

import type { Prisma } from "@prisma/client";
import { prefilledTherapist } from "./rules";

export async function addMissingSessions(
  tx: Prisma.TransactionClient,
  input: { childId: string; currentMonth: string },
): Promise<number> {
  const plans = await tx.monthlyPlan.findMany({
    where: {
      childId: input.childId,
      month: { gte: new Date(`${input.currentMonth}T00:00:00.000Z`) },
      status: { not: "LOCKED" },
    },
    select: { id: true, sessions: { select: { therapyId: true } } },
  });
  if (plans.length === 0) {
    return 0;
  }
  const services = await tx.childTherapyEnrollment.findMany({
    where: { childId: input.childId },
    select: { therapyId: true, therapy: { select: { sortOrder: true } } },
  });
  const pairings = await tx.childTherapist.findMany({
    where: { childId: input.childId },
    select: { therapyId: true, userId: true },
  });
  const missing = plans.flatMap((plan) =>
    services
      .filter((service) => !plan.sessions.some((session) => session.therapyId === service.therapyId))
      .map((service) => ({
        planId: plan.id,
        therapyId: service.therapyId,
        therapistId: prefilledTherapist(service.therapyId, pairings),
        sortOrder: service.therapy.sortOrder,
      })),
  );
  if (missing.length > 0) {
    await tx.planSession.createMany({ data: missing });
  }
  return missing.length;
}
