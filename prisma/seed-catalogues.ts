import type { PrismaClient } from "@prisma/client";
import { BRANCHES, DIAGNOSES, THERAPIES } from "./catalogue-data.ts";

// The seed runs on every container start (see docker/entrypoint.sh), so it must
// never undo an administrator's work. Once the marker below exists, the catalogues
// belong to the administrators and the seed leaves them alone: a deleted entry stays
// deleted, a renamed one keeps its new name, a deactivated one stays deactivated.
export const CATALOGUES_SEEDED_KEY = "seed.catalogues.v1";

export type SeedResult =
  | { ran: false }
  | { ran: true; branches: number; diagnoses: number; therapies: number };

type Db = Pick<PrismaClient, "$transaction">;

function lower(value: string): string {
  return value.trim().toLowerCase();
}

export async function seedCatalogues(db: Db): Promise<SeedResult> {
  return db.$transaction(async (tx) => {
    const marker = await tx.systemSetting.findUnique({ where: { key: CATALOGUES_SEEDED_KEY } });
    if (marker) {
      return { ran: false } as const;
    }

    // Adding only what is missing makes this safe when the marker is absent but rows
    // exist, for example after a restore or a first run that stopped part-way.
    const [branches, diagnoses, therapies] = await Promise.all([
      tx.branch.findMany({ select: { key: true, name: true } }),
      tx.diagnosis.findMany({ select: { key: true, name: true, isOther: true } }),
      tx.therapy.findMany({ select: { key: true, name: true, isOther: true } }),
    ]);

    const haveBranch = (seed: { key: string; name: string }) =>
      branches.some((row) => row.key === seed.key || lower(row.name) === lower(seed.name));
    const haveDiagnosis = (seed: { key: string; name: string; isOther?: true }) =>
      diagnoses.some(
        (row) =>
          row.key === seed.key ||
          lower(row.name) === lower(seed.name) ||
          (seed.isOther === true && row.isOther),
      );
    const haveTherapy = (seed: { key: string; name: string; isOther?: true }) =>
      therapies.some(
        (row) =>
          row.key === seed.key ||
          lower(row.name) === lower(seed.name) ||
          (seed.isOther === true && row.isOther),
      );

    const newBranches = BRANCHES.map((seed, index) => ({ seed, index })).filter(
      ({ seed }) => !haveBranch(seed),
    );
    const newDiagnoses = DIAGNOSES.map((seed, index) => ({ seed, index })).filter(
      ({ seed }) => !haveDiagnosis(seed),
    );
    const newTherapies = THERAPIES.map((seed, index) => ({ seed, index })).filter(
      ({ seed }) => !haveTherapy(seed),
    );

    if (newBranches.length > 0) {
      await tx.branch.createMany({
        data: newBranches.map(({ seed, index }) => ({
          key: seed.key,
          name: seed.name,
          sortOrder: (index + 1) * 10,
        })),
      });
    }
    if (newDiagnoses.length > 0) {
      await tx.diagnosis.createMany({
        data: newDiagnoses.map(({ seed, index }) => ({
          key: seed.key,
          code: seed.code ?? null,
          name: seed.name,
          isOther: seed.isOther === true,
          sortOrder: (index + 1) * 10,
        })),
      });
    }
    if (newTherapies.length > 0) {
      await tx.therapy.createMany({
        data: newTherapies.map(({ seed, index }) => ({
          key: seed.key,
          name: seed.name,
          shortName: seed.shortName ?? null,
          kind: seed.kind,
          takesGoals: seed.takesGoals,
          isOther: seed.isOther === true,
          sortOrder: (index + 1) * 10,
        })),
      });
    }

    await tx.systemSetting.create({
      data: { key: CATALOGUES_SEEDED_KEY, value: new Date().toISOString() },
    });

    return {
      ran: true,
      branches: newBranches.length,
      diagnoses: newDiagnoses.length,
      therapies: newTherapies.length,
    } as const;
  });
}
