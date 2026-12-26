import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type DiagnosisRow = {
  id: string;
  name: string;
  code: string | null;
  active: boolean;
  isOther: boolean;
  sortOrder: number;
  childCount: number;
};

type Reader = Pick<Prisma.TransactionClient, "diagnosis">;

// How many children carry this diagnosis. Children are not linked to diagnoses yet
// (task F4), so this is zero. When the link is added, count here and nowhere else:
// the list, the delete rule and the usage label all read from this function.
export async function countChildrenUsingDiagnosis(
  _client: Reader,
  _diagnosisId: string,
): Promise<number> {
  return 0;
}

export async function listDiagnoses(): Promise<DiagnosisRow[]> {
  const rows = await prisma.diagnosis.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, code: true, active: true, isOther: true, sortOrder: true },
  });
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      childCount: await countChildrenUsingDiagnosis(prisma, row.id),
    })),
  );
}
