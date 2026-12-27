"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { childScope, specialistForSave } from "./access";
import type { Pairing, TherapistPerson } from "./eligibility";
import { reviewSettings } from "./settings";
import { writeSettings } from "./settings-write";

// The profile and therapy settings: the lead child specialist and the therapist for each enrolled service.
// Enrolments are changed on the proforma, not here.

export type SettingsFormState = { error: string; specialistId: string; pairings: Pairing[] };

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

// Each therapist choice is posted as "therapyId|userId". Ids never contain "|".
function parsePairing(value: string): Pairing[] {
  const [therapyId, userId] = value.split("|");
  return therapyId && userId ? [{ therapyId, userId }] : [];
}

export async function saveSettings(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const user = await requireRole(["ADMIN", "SPECIALIST"]);
  const id = text(formData, "id").trim();
  const submittedSpecialist = text(formData, "specialistId").trim();
  const pairings = formData.getAll("pairing").flatMap((value) => parsePairing(String(value)));
  const fail = (error: string): SettingsFormState => ({ error, specialistId: submittedSpecialist, pairings });

  // A specialist can only reach children they are the specialist for. Anyone else gets "not found".
  const row = await prisma.child.findFirst({
    where: { id, ...childScope(user.role, user.id) },
    select: {
      specialistId: true,
      branchId: true,
      therapies: {
        select: { therapyId: true, therapists: { select: { userId: true } } },
      },
    },
  });
  if (!row) {
    return fail("That child was not found.");
  }
  const specialistId = specialistForSave(user.role, user.id, row.specialistId, submittedSpecialist);

  const enrolledTherapyIds = row.therapies.map((enrolment) => enrolment.therapyId);
  const savedPairings: Pairing[] = row.therapies.flatMap((enrolment) =>
    enrolment.therapists.map((link) => ({ therapyId: enrolment.therapyId, userId: link.userId })),
  );
  // Active therapists, plus anyone already attached to the child, so that nobody is dropped silently.
  const attached = [...new Set([...savedPairings, ...pairings].map((pairing) => pairing.userId))];

  const [specialists, staff, therapies] = await Promise.all([
    prisma.user.findMany({ where: { role: "SPECIALIST", active: true }, select: { id: true } }),
    prisma.user.findMany({
      where: { role: "STAFF", OR: [{ active: true }, { id: { in: attached } }] },
      select: {
        id: true,
        name: true,
        active: true,
        branchId: true,
        therapyQualifications: { select: { therapyId: true } },
      },
    }),
    prisma.therapy.findMany({ where: { id: { in: enrolledTherapyIds } }, select: { id: true, name: true } }),
  ]);

  const people = new Map<string, TherapistPerson>(
    staff.map((person) => [
      person.id,
      {
        name: person.name,
        active: person.active,
        branchId: person.branchId,
        therapyIds: person.therapyQualifications.map((link) => link.therapyId),
      },
    ]),
  );
  const review = reviewSettings({
    specialistId,
    specialistIds: [...specialists.map((person) => person.id), row.specialistId],
    pairings,
    childBranchId: row.branchId,
    enrolledTherapyIds,
    savedPairings,
    therapyNames: new Map(therapies.map((therapy) => [therapy.id, therapy.name])),
    people,
  });
  if (review.error) {
    return fail(review.error);
  }

  const result = await prisma.$transaction((tx) =>
    writeSettings(tx, { actorId: user.id, childId: id, specialistId, pairings: review.pairings }),
  );
  if (result.error) {
    return fail(result.error);
  }

  redirect(`/children/${encodeURIComponent(id)}/settings?notice=${encodeURIComponent("Settings saved.")}`);
}
