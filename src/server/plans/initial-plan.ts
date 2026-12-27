// The initial monthly plan, created when a child's settings are saved (decision D7: the admission month).
// One session for each enrolled service, with the therapist chosen for it in Settings. A service with no
// therapist yet gets a session without one, because the plan can be created before every service has a
// therapist (decision D8). Runs inside the caller's transaction.

import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/server/audit/log";
import type { Pairing } from "@/server/children/eligibility";

export type EnrolledService = { therapyId: string; sortOrder: number };

// One session per enrolled service, in the catalogue's order. The therapist is the one chosen for that service.
export function sessionsForInitialPlan(
  services: readonly EnrolledService[],
  pairings: readonly Pairing[],
): { therapyId: string; therapistId: string | null; sortOrder: number }[] {
  return [...services]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((service) => ({
      therapyId: service.therapyId,
      therapistId: pairings.find((pairing) => pairing.therapyId === service.therapyId)?.userId ?? null,
      sortOrder: service.sortOrder,
    }));
}

// Returns whether a plan was created. A plan that already exists for that month is left as it is.
export async function createInitialPlan(
  tx: Prisma.TransactionClient,
  input: {
    actorId: string;
    childId: string;
    monthStart: string;
    services: readonly EnrolledService[];
    pairings: readonly Pairing[];
  },
): Promise<{ created: boolean }> {
  const month = new Date(`${input.monthStart}T00:00:00.000Z`);
  const existing = await tx.monthlyPlan.findUnique({
    where: { childId_month: { childId: input.childId, month } },
    select: { id: true },
  });
  if (existing) {
    return { created: false };
  }

  const plan = await tx.monthlyPlan.create({
    data: {
      childId: input.childId,
      month,
      createdById: input.actorId,
      sessions: { create: sessionsForInitialPlan(input.services, input.pairings) },
    },
    select: { id: true },
  });
  await writeAudit(tx, {
    actorId: input.actorId,
    action: "plan.create",
    entityType: "MonthlyPlan",
    entityId: plan.id,
    childId: input.childId,
    after: { month: input.monthStart, status: "DRAFT", sessions: input.services.length },
  });
  return { created: true };
}
