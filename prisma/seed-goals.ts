import type { PrismaClient } from "@prisma/client";
import { goalKey } from "../src/server/goals/rules";
import { GOAL_SEEDS } from "./goal-data";

// The starting goals are added once. After that the list belongs to the administrators: a goal
// they delete is not brought back on the next start, and an edited goal keeps its new wording.
export const GOALS_SEEDED_KEY = "seed.goals.v1";

type Db = Pick<PrismaClient, "$transaction">;

export type GoalSeedResult = { ran: false } | { ran: true; goals: number };

export async function seedGoals(db: Db): Promise<GoalSeedResult> {
  return db.$transaction(async (tx) => {
    const marker = await tx.systemSetting.findUnique({ where: { key: GOALS_SEEDED_KEY } });
    if (marker) {
      return { ran: false } as const;
    }

    const therapies = await tx.therapy.findMany({
      where: { key: { in: GOAL_SEEDS.map((seed) => seed.therapy) } },
      select: { id: true, key: true },
    });
    const idByKey = new Map(therapies.map((therapy) => [therapy.key, therapy.id]));

    const data = GOAL_SEEDS.flatMap((seed) => {
      const therapyId = idByKey.get(seed.therapy);
      if (!therapyId) {
        return [];
      }
      return seed.goals.map((title, index) => ({
        therapyId,
        title,
        titleKey: goalKey(title),
        sortOrder: (index + 1) * 10,
      }));
    });

    // skipDuplicates keeps a second run, or a partly finished first run, from adding anything twice.
    const created = await tx.therapyGoal.createMany({ data, skipDuplicates: true });
    await tx.systemSetting.create({
      data: { key: GOALS_SEEDED_KEY, value: new Date().toISOString() },
    });
    return { ran: true, goals: created.count } as const;
  });
}
