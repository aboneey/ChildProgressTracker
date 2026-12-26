import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Role } from "@/server/auth/roles";
import { childScope } from "@/server/children/access";
import { ALL_BRANCHES } from "@/server/children/branch";
import { directoryKpis, directoryState, type DirectoryAction, type DirectoryState, type PlanState } from "@/server/plans/states";
import { actionForViewer, ALL_SERVICES, clampPage, shiftMonth, totalPagesFor, type StatusFilter } from "./view";

export type DirectoryFilters = { q: string; status: StatusFilter; branch: string; service: string };

export type DirectoryRow = {
  id: string;
  code: string;
  name: string;
  dateOfBirth: string;
  active: boolean;
  branchName: string;
  specialistName: string;
  /** `chip` is the short label shown on the row; `name` is the full name. */
  services: { name: string; chip: string }[];
  state: DirectoryState;
  action: DirectoryAction;
};

export type DirectoryData = {
  kpis: { totalActive: number; activePlans: number; drafts: number; rolloverDue: number };
  rows: DirectoryRow[];
  total: number;
  page: number;
  totalPages: number;
};

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

// The four KPI cards count everything the viewer can see, whatever the table's filters are. The table
// itself is filtered and paged. Plans are read for the current and previous month only.
export async function loadDirectory(
  viewer: { id: string; role: Role },
  input: { filters: DirectoryFilters; page: number; pageSize: number; currentMonth: string },
): Promise<DirectoryData> {
  const scope = childScope(viewer.role, viewer.id);
  const previousMonth = shiftMonth(input.currentMonth, -1);

  const inScope = await prisma.child.findMany({ where: scope, select: { id: true, status: true } });
  const plans = inScope.length
    ? await prisma.monthlyPlan.findMany({
        where: {
          childId: { in: inScope.map((child) => child.id) },
          month: { in: [new Date(`${input.currentMonth}T00:00:00.000Z`), new Date(`${previousMonth}T00:00:00.000Z`)] },
        },
        select: { childId: true, month: true, status: true },
      })
    : [];

  const planOf = new Map<string, { current: PlanState | null; previous: PlanState | null }>();
  for (const plan of plans) {
    const entry = planOf.get(plan.childId) ?? { current: null, previous: null };
    if (dateOnly(plan.month) === input.currentMonth) {
      entry.current = plan.status;
    } else {
      entry.previous = plan.status;
    }
    planOf.set(plan.childId, entry);
  }
  const stateOf = (childId: string, active: boolean): DirectoryState => {
    const plan = planOf.get(childId);
    return directoryState({ childActive: active, currentPlan: plan?.current ?? null, previousPlan: plan?.previous ?? null });
  };

  const kpis = directoryKpis(inScope.map((child) => stateOf(child.id, child.status === "ACTIVE")));

  const { filters } = input;
  const where: Prisma.ChildWhereInput = {
    ...scope,
    ...(filters.status === "all" ? {} : { status: filters.status === "active" ? "ACTIVE" : "INACTIVE" }),
    ...(filters.branch === ALL_BRANCHES ? {} : { branchId: filters.branch }),
    ...(filters.service === ALL_SERVICES ? {} : { therapies: { some: { therapyId: filters.service } } }),
    ...(filters.q
      ? {
          OR: [
            { name: { contains: filters.q, mode: "insensitive" } },
            { code: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const total = await prisma.child.count({ where });
  const totalPages = totalPagesFor(total, input.pageSize);
  const page = clampPage(input.page, totalPages);

  const children = await prisma.child.findMany({
    where,
    orderBy: [{ status: "asc" }, { name: "asc" }],
    skip: (page - 1) * input.pageSize,
    take: input.pageSize,
    select: {
      id: true,
      code: true,
      name: true,
      dateOfBirth: true,
      status: true,
      branch: { select: { name: true } },
      specialist: { select: { name: true } },
      therapies: {
        orderBy: { therapy: { sortOrder: "asc" } },
        select: { therapy: { select: { name: true, shortName: true } } },
      },
    },
  });

  const rows: DirectoryRow[] = children.map((child) => {
    const active = child.status === "ACTIVE";
    const state = stateOf(child.id, active);
    return {
      id: child.id,
      code: child.code,
      name: child.name,
      dateOfBirth: dateOnly(child.dateOfBirth),
      active,
      branchName: child.branch.name,
      specialistName: child.specialist.name,
      services: child.therapies.map((enrolment) => ({
        name: enrolment.therapy.name,
        chip: enrolment.therapy.shortName ?? enrolment.therapy.name,
      })),
      state,
      action: actionForViewer(viewer.role, state),
    };
  });

  return { kpis, rows, total, page, totalPages };
}
