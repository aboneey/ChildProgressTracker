"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { childScope, specialistForSave } from "./access";
import { reviewIntake, type IntakeDraft, type IntakeMode } from "./intake";
import { calendarDate } from "./profile";
import { writeIntake } from "./intake-write";

// The student proforma's save: "Save Proforma Draft" and "Save & Configure Therapy Settings". Both save
// every section; a draft needs only what the database requires, and a complete record needs the rest.
// The page reads its values back from the form state, so a failed save keeps what was typed.

export type IntakeFormState = IntakeDraft & { error: string; warnings: string[] };

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function draftFromForm(formData: FormData): IntakeDraft {
  return {
    code: text(formData, "code"),
    name: text(formData, "name"),
    dateOfBirth: text(formData, "dateOfBirth"),
    enrolledOn: text(formData, "enrolledOn"),
    status: text(formData, "status"),
    retained: formData.get("retained") === "true",
    specialistId: text(formData, "specialistId"),
    branchId: text(formData, "branchId"),
    fatherName: text(formData, "fatherName"),
    motherName: text(formData, "motherName"),
    contactNumber: text(formData, "contactNumber"),
    address: text(formData, "address"),
    udidNumber: text(formData, "udidNumber"),
    diagnosisIds: formData.getAll("diagnosis").map(String),
    otherDiagnosisText: text(formData, "otherDiagnosisText"),
    therapyIds: formData.getAll("enrolledTherapy").map(String),
    otherServiceChosen: formData.get("otherService") === "yes",
    otherServiceText: text(formData, "otherServiceText"),
  };
}

function failed(draft: IntakeDraft, error: string, warnings: string[] = []): IntakeFormState {
  return { ...draft, error, warnings };
}

export async function saveIntake(_prev: IntakeFormState, formData: FormData): Promise<IntakeFormState> {
  const user = await requireRole(["ADMIN", "SPECIALIST"]);
  const draft = draftFromForm(formData);
  const mode: IntakeMode = text(formData, "mode") === "complete" ? "complete" : "draft";
  const id = text(formData, "id").trim();

  // A specialist can only reach children they are the specialist for. Anyone else gets "not found".
  const row = id
    ? await prisma.child.findFirst({
        where: { id, ...childScope(user.role, user.id) },
        select: {
          specialistId: true,
          branchId: true,
          diagnoses: { select: { diagnosisId: true } },
          therapies: { select: { therapyId: true } },
        },
      })
    : null;
  if (id && !row) {
    return failed(draft, "That child was not found.");
  }
  draft.specialistId = specialistForSave(user.role, user.id, row?.specialistId ?? null, draft.specialistId);

  const [branches, diagnoses, therapies, specialists] = await Promise.all([
    prisma.branch.findMany({ select: { id: true, name: true, active: true } }),
    prisma.diagnosis.findMany({ select: { id: true, active: true, isOther: true } }),
    prisma.therapy.findMany({ select: { id: true, name: true, active: true, isOther: true } }),
    prisma.user.findMany({ where: { role: "SPECIALIST", active: true }, select: { id: true } }),
  ]);

  const review = reviewIntake(draft, mode, calendarDate(new Date(), getAppTimezone()), {
    branches,
    diagnoses,
    therapies,
    specialistIds: [...specialists.map((person) => person.id), ...(row ? [row.specialistId] : [])],
    current: {
      branchId: row?.branchId ?? "",
      diagnosisIds: row?.diagnoses.map((link) => link.diagnosisId) ?? [],
      therapyIds: row?.therapies.map((enrolment) => enrolment.therapyId) ?? [],
    },
  });
  if (review.error) {
    return failed(draft, review.error, review.warnings);
  }

  let childId: string;
  try {
    const result = await prisma.$transaction((tx) =>
      writeIntake(tx, { actorId: user.id, mode, childId: row ? id : null, value: review.value }),
    );
    if (result.error) {
      return failed(draft, result.error, review.warnings);
    }
    childId = result.childId;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return failed(draft, "A child with this ID or UDID already exists.", review.warnings);
    }
    throw error;
  }

  redirect(
    `/children/${childId}?notice=${encodeURIComponent(mode === "complete" ? "Proforma complete." : "Proforma draft saved.")}`,
  );
}
