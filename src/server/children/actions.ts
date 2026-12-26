"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { getAppTimezone } from "@/lib/env";
import { calendarDate, reviewChildDraft, type ChildDraft, type ChildInput } from "./profile";
import { reviewBranchChoice } from "./branch";
import { childScope, specialistForSave } from "./access";
import { childAuditValues } from "./audit";
import { writeAudit } from "@/server/audit/log";
import {
  assignedUserIds,
  pairingKey,
  reviewEnrollments,
  reviewPairings,
  type Pairing,
  type TherapistPerson,
} from "./eligibility";

// The form's draft: the profile fields, the therapies ticked, and the therapist chosen for each.
export type ChildDraftWithPairings = ChildDraft & { pairings: Pairing[] };
export type ChildFormState = ChildDraftWithPairings & { error: string };

// What is saved for the child today. Used to work out what to add and what to remove.
type SavedChild = {
  specialistId: string;
  branchId: string;
  assignedIds: string[];
  therapyIds: string[];
  pairings: Pairing[];
};

const NOTHING_SAVED: SavedChild = {
  specialistId: "",
  branchId: "",
  assignedIds: [],
  therapyIds: [],
  pairings: [],
};

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

// Each therapist choice is posted as "therapyId|userId". Ids never contain "|".
function parsePairing(value: string): Pairing[] {
  const [therapyId, userId] = value.split("|");
  return therapyId && userId ? [{ therapyId, userId }] : [];
}

function draftFromForm(formData: FormData): ChildDraftWithPairings {
  return {
    code: text(formData, "code"),
    name: text(formData, "name"),
    dateOfBirth: text(formData, "dateOfBirth"),
    enrolledOn: text(formData, "enrolledOn"),
    status: text(formData, "status"),
    retained: formData.get("retained") === "true",
    specialistId: text(formData, "specialistId"),
    branchId: text(formData, "branchId"),
    therapyIds: formData.getAll("enrolledTherapy").map(String),
    pairings: formData.getAll("pairing").flatMap((value) => parsePairing(String(value))),
  };
}

function failed(draft: ChildDraftWithPairings, error: string): ChildFormState {
  return { ...draft, error };
}

type Checked = { error: string; value: ChildInput; pairings: Pairing[] };

async function checkedInput(draft: ChildDraftWithPairings, saved: SavedChild | null): Promise<Checked> {
  const reviewed = reviewChildDraft(draft, calendarDate(new Date(), getAppTimezone()));
  if (reviewed.error) {
    return { error: reviewed.error, value: reviewed.value, pairings: [] };
  }

  const [specialists, staff, therapies, branches] = await Promise.all([
    prisma.user.findMany({
      where: { role: "SPECIALIST", active: true },
      select: { id: true },
    }),
    prisma.user.findMany({
      where: { role: "STAFF" },
      select: {
        id: true,
        name: true,
        active: true,
        branchId: true,
        therapyQualifications: { select: { therapyId: true } },
      },
    }),
    prisma.therapy.findMany({
      select: { id: true, name: true, active: true, isOther: true },
    }),
    prisma.branch.findMany({
      select: { id: true, name: true, active: true },
    }),
  ]);

  const enrolment = reviewEnrollments(reviewed.value.therapyIds, therapies, saved?.therapyIds ?? []);
  if (enrolment.error) {
    return { error: enrolment.error, value: reviewed.value, pairings: [] };
  }

  const allowedSpecialists = new Set(specialists.map((person) => person.id));
  if (saved) {
    allowedSpecialists.add(saved.specialistId);
  }
  if (!allowedSpecialists.has(reviewed.value.specialistId)) {
    return { error: "Choose an active child specialist.", value: reviewed.value, pairings: [] };
  }

  const branch = reviewBranchChoice(reviewed.value.branchId, branches, saved?.branchId ?? "");
  if (branch.error) {
    return { error: branch.error, value: reviewed.value, pairings: [] };
  }

  // Active therapists, plus anyone already attached to the child, so that nobody is dropped silently.
  const attached = new Set([
    ...(saved?.assignedIds ?? []),
    ...(saved?.pairings.map((pairing) => pairing.userId) ?? []),
  ]);
  const people = new Map<string, TherapistPerson>();
  for (const person of staff) {
    if (person.active || attached.has(person.id)) {
      people.set(person.id, {
        name: person.name,
        active: person.active,
        branchId: person.branchId,
        therapyIds: person.therapyQualifications.map((link) => link.therapyId),
      });
    }
  }

  const pairing = reviewPairings({
    pairings: draft.pairings,
    childBranchId: branch.branchId,
    enrolledTherapyIds: enrolment.therapyIds,
    savedPairings: saved?.pairings ?? [],
    therapyNames: new Map(therapies.map((therapy) => [therapy.id, therapy.name])),
    people,
  });
  if (pairing.error) {
    return { error: pairing.error, value: reviewed.value, pairings: [] };
  }

  return {
    error: "",
    value: { ...reviewed.value, therapyIds: enrolment.therapyIds, branchId: branch.branchId },
    pairings: pairing.pairings,
  };
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function storedDates(value: ChildInput) {
  return {
    code: value.code,
    name: value.name,
    dateOfBirth: new Date(`${value.dateOfBirth}T00:00:00.000Z`),
    enrolledOn: new Date(`${value.enrolledOn}T00:00:00.000Z`),
    status: value.status,
    retained: value.retained,
    specialistId: value.specialistId,
    branchId: value.branchId,
  };
}

export async function saveChild(
  _prev: ChildFormState,
  formData: FormData,
): Promise<ChildFormState> {
  const user = await requireRole(["ADMIN", "SPECIALIST"]);
  const draft = draftFromForm(formData);
  const id = text(formData, "id").trim();

  // A specialist can only reach children they are the specialist for. Anyone else gets "not found".
  const row = id
    ? await prisma.child.findFirst({
        where: { id, ...childScope(user.role, user.id) },
        select: {
          code: true,
          name: true,
          dateOfBirth: true,
          enrolledOn: true,
          status: true,
          retained: true,
          specialistId: true,
          branchId: true,
          assignments: { select: { userId: true } },
          therapies: {
            select: {
              therapyId: true,
              therapists: { select: { userId: true } },
            },
          },
        },
      })
    : null;
  if (id && !row) {
    return failed(draft, "That child was not found.");
  }
  draft.specialistId = specialistForSave(user.role, user.id, row?.specialistId ?? null, draft.specialistId);

  const saved: SavedChild | null = row
    ? {
        specialistId: row.specialistId,
        branchId: row.branchId,
        assignedIds: row.assignments.map((assignment) => assignment.userId),
        therapyIds: row.therapies.map((enrolment) => enrolment.therapyId),
        pairings: row.therapies.flatMap((enrolment) =>
          enrolment.therapists.map((link) => ({ therapyId: enrolment.therapyId, userId: link.userId })),
        ),
      }
    : null;

  const reviewed = await checkedInput(draft, saved);
  if (reviewed.error) {
    return failed(draft, reviewed.error);
  }

  const before =
    row && saved
      ? childAuditValues(
          {
            code: row.code,
            name: row.name,
            dateOfBirth: isoDate(row.dateOfBirth),
            enrolledOn: isoDate(row.enrolledOn),
            status: row.status,
            retained: row.retained,
            specialistId: row.specialistId,
            branchId: row.branchId,
          },
          saved.therapyIds,
          saved.pairings,
        )
      : undefined;

  const previous = saved ?? NOTHING_SAVED;
  const nextPairKeys = new Set(reviewed.pairings.map(pairingKey));
  const savedPairKeys = new Set(previous.pairings.map(pairingKey));
  const nextTherapies = new Set(reviewed.value.therapyIds);
  const savedTherapies = new Set(previous.therapyIds);

  let childId: string;
  try {
    childId = await prisma.$transaction(async (tx) => {
      const data = storedDates(reviewed.value);
      const child = id
        ? await tx.child.update({ where: { id }, data })
        : await tx.child.create({ data });

      // Only the differences are written, so rows that stay keep their original dates.
      // Pairings are removed before the enrolments they depend on.
      for (const pairing of previous.pairings.filter((item) => !nextPairKeys.has(pairingKey(item)))) {
        await tx.childTherapist.deleteMany({
          where: { childId: child.id, therapyId: pairing.therapyId, userId: pairing.userId },
        });
      }
      const droppedTherapies = previous.therapyIds.filter((therapyId) => !nextTherapies.has(therapyId));
      if (droppedTherapies.length > 0) {
        await tx.childTherapyEnrollment.deleteMany({
          where: { childId: child.id, therapyId: { in: droppedTherapies } },
        });
      }
      const addedTherapies = reviewed.value.therapyIds.filter((therapyId) => !savedTherapies.has(therapyId));
      if (addedTherapies.length > 0) {
        await tx.childTherapyEnrollment.createMany({
          data: addedTherapies.map((therapyId) => ({ childId: child.id, therapyId })),
        });
      }
      const addedPairings = reviewed.pairings.filter((item) => !savedPairKeys.has(pairingKey(item)));
      if (addedPairings.length > 0) {
        await tx.childTherapist.createMany({
          data: addedPairings.map((item) => ({ childId: child.id, ...item })),
        });
      }

      // Access is derived from the pairings: a therapist works with the child only if they are
      // paired with one of the child's therapies.
      await tx.childAssignment.deleteMany({ where: { childId: child.id } });
      const assigned = assignedUserIds(reviewed.pairings);
      if (assigned.length > 0) {
        await tx.childAssignment.createMany({
          data: assigned.map((userId) => ({ childId: child.id, userId })),
        });
      }

      await writeAudit(tx, {
        actorId: user.id,
        action: id ? "child.update" : "child.create",
        entityType: "Child",
        entityId: child.id,
        childId: child.id,
        before,
        after: childAuditValues(reviewed.value, reviewed.value.therapyIds, reviewed.pairings),
      });
      return child.id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return failed(draft, "A child with this ID already exists.");
    }
    throw error;
  }

  redirect(`/children/${childId}?notice=${encodeURIComponent(id ? "Child saved." : "Child enrolled.")}`);
}
