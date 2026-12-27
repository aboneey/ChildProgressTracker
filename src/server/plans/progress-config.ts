// Reads the progress thresholds from the settings table. Kept apart from progress.ts so the rules stay free of
// database imports. A missing setting gives the defaults (see progress.ts).

import type { Prisma } from "@prisma/client";
import { PROGRESS_THRESHOLDS_KEY, thresholdsFrom, type ProgressThresholds } from "./progress";

export async function readProgressThresholds(
  client: Pick<Prisma.TransactionClient, "systemSetting">,
): Promise<ProgressThresholds> {
  const row = await client.systemSetting.findUnique({ where: { key: PROGRESS_THRESHOLDS_KEY } });
  return thresholdsFrom(row?.value ?? null);
}
