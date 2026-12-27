import type { ChildStatus, Prisma } from "@prisma/client";
import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Role } from "@/server/auth/roles";
import { childScope } from "./access";
import { ALL_BRANCHES, branchFilterValue, type BranchChoice } from "./branch";
import type { Pairing } from "./eligibility";

const listInclude = {
  specialist: { select: { name: true } },
  branch: { select: { name: true } },
  _count: { select: { assignments: true } },
} satisfies Prisma.ChildInclude;

export type ChildListItem = Prisma.ChildGetPayload<{ include: typeof listInclude }>;

const detailInclude = {
  specialist: { select: { id: true, name: true, active: true } },
  branch: { select: { id: true, name: true, active: true } },
  diagnoses: {
    orderBy: { diagnosis: { sortOrder: "asc" } },
    select: { diagnosisId: true, diagnosis: { select: { name: true, active: true } } },
  },
  assignments: {
    orderBy: { user: { name: "asc" } },
    select: {
      userId: true,
      user: { select: { id: true, name: true, active: true } },
    },
  },
  therapies: {
    orderBy: { therapy: { sortOrder: "asc" } },
    select: {
      therapy: { select: { id: true, name: true, active: true } },
      therapists: {
        orderBy: { user: { name: "asc" } },
        select: { user: { select: { id: true, name: true, active: true } } },
      },
    },
  },
} satisfies Prisma.ChildInclude;

export type ChildDetail = Prisma.ChildGetPayload<{ include: typeof detailInclude }>;

export type DiagnosisOption = { id: string; name: string; code: string | null; active: boolean; isOther: boolean };

// The choices on the student proforma. An inactive branch, specialist, service or diagnosis is offered only
// when the child already has it, so a saved record can still be shown and kept. The built-in "Others" service
// is not offered: an other service is written in the text box instead.
export async function intakeChoices(current?: {
  specialistId: string;
  branchId: string;
  diagnosisIds: readonly string[];
  therapyIds: readonly string[];
}): Promise<{
  specialists: PersonOption[];
  branches: BranchChoice[];
  diagnoses: DiagnosisOption[];
  therapies: TherapyOption[];
}> {
  const diagnosisIds = [...(current?.diagnosisIds ?? [])];
  const therapyIds = [...(current?.therapyIds ?? [])];
  const [specialists, branches, diagnoses, therapies] = await Promise.all([
    prisma.user.findMany({
      where: {
        OR: [{ role: "SPECIALIST", active: true }, ...(current?.specialistId ? [{ id: current.specialistId }] : [])],
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, active: true },
    }),
    prisma.branch.findMany({
      where: { OR: [{ active: true }, ...(current?.branchId ? [{ id: current.branchId }] : [])] },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, active: true },
    }),
    prisma.diagnosis.findMany({
      where: { OR: [{ active: true }, ...(diagnosisIds.length ? [{ id: { in: diagnosisIds } }] : [])] },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, code: true, active: true, isOther: true },
    }),
    prisma.therapy.findMany({
      where: { OR: [{ active: true, isOther: false }, ...(therapyIds.length ? [{ id: { in: therapyIds } }] : [])] },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, active: true },
    }),
  ]);
  return { specialists, branches, diagnoses, therapies };
}

export type PersonOption = {
  id: string;
  name: string;
  active: boolean;
};

export type TherapistOption = PersonOption & {
  /** Therapies this person is qualified to deliver. */
  therapyIds: string[];
  branchId: string | null;
};

export type TherapyOption = {
  id: string;
  name: string;
  active: boolean;
};

export type ChildFilters = {
  q: string;
  status: "ALL" | ChildStatus;
  /** A branch id, or ALL_BRANCHES. */
  branch: string;
};

export function listFilters(
  input: { q?: string; status?: string; branch?: string },
  knownBranchIds: readonly string[] = [],
): ChildFilters {
  const q = (input.q ?? "").trim().slice(0, 80);
  const status = input.status === "active" ? "ACTIVE" : input.status === "inactive" ? "INACTIVE" : "ALL";
  return { q, status, branch: branchFilterValue(input.branch, knownBranchIds) };
}

export async function listChildren(
  viewer: { id: string; role: Role },
  filters: ChildFilters,
): Promise<ChildListItem[]> {
  return prisma.child.findMany({
    where: {
      ...childScope(viewer.role, viewer.id),
      ...(filters.status === "ALL" ? {} : { status: filters.status }),
      ...(filters.branch === ALL_BRANCHES ? {} : { branchId: filters.branch }),
      ...(filters.q
        ? {
            OR: [
              { name: { contains: filters.q, mode: "insensitive" } },
              { code: { contains: filters.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: listInclude,
    orderBy: [{ status: "asc" }, { name: "asc" }],
  });
}

// Every branch, active or not, for the filter. A child can belong to a branch that has since
// been deactivated, and the filter must still find those children.
export async function branchFilterOptions(): Promise<BranchChoice[]> {
  return prisma.branch.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, active: true },
  });
}

export const visibleChild = cache(async function visibleChild(
  viewer: { id: string; role: Role },
  id: string,
): Promise<ChildDetail | null> {
  return prisma.child.findFirst({
    where: { id, ...childScope(viewer.role, viewer.id) },
    include: detailInclude,
  });
});

// The choices on the child form.
//  - Branches: active ones, plus the child's current branch.
//  - Therapies: active ones, plus any the child is already enrolled for.
//  - Therapists: active ones, plus anyone already attached to the child, each with the therapies
//    they are qualified for. The form narrows them to each therapy; the server checks the same rule.
export async function assignmentChoices(child?: {
  specialistId: string;
  branchId: string;
  therapistIds: string[];
  therapyIds: string[];
  pairings: Pairing[];
}): Promise<{
  specialists: PersonOption[];
  branches: BranchChoice[];
  therapists: TherapistOption[];
  therapies: TherapyOption[];
}> {
  const keep = [
    child?.specialistId,
    ...(child?.therapistIds ?? []),
    ...(child?.pairings.map((pairing) => pairing.userId) ?? []),
  ].filter((id): id is string => Boolean(id));
  const enrolled = child?.therapyIds ?? [];

  const [people, therapies, branches] = await Promise.all([
    prisma.user.findMany({
      where: {
        OR: [
          { role: "SPECIALIST", active: true },
          { role: "STAFF", active: true },
          ...(keep.length > 0 ? [{ id: { in: keep } }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        role: true,
        active: true,
        branchId: true,
        therapyQualifications: { select: { therapyId: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.therapy.findMany({
      where: {
        OR: [
          { active: true, isOther: false },
          ...(enrolled.length > 0 ? [{ id: { in: enrolled } }] : []),
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, active: true },
    }),
    prisma.branch.findMany({
      where: {
        OR: [{ active: true }, ...(child?.branchId ? [{ id: child.branchId }] : [])],
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, active: true },
    }),
  ]);

  return {
    specialists: people
      .filter((person) => person.role === "SPECIALIST")
      .map(({ id, name, active }) => ({ id, name, active })),
    branches,
    therapists: people
      .filter((person) => person.role === "STAFF")
      .map((person) => ({
        id: person.id,
        name: person.name,
        active: person.active,
        branchId: person.branchId,
        therapyIds: person.therapyQualifications.map((link) => link.therapyId),
      })),
    therapies,
  };
}
