"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { admissionYearPrefix, nextAdmissionCode } from "./admission-code";
import { childScope, specialistForSave } from "./access";
import { reviewIntake, type IntakeDraft, type IntakeMode } from "./intake";
import { calendarDate } from "./profile";
import { writeIntake } from "./intake-write";

// The student proforma's save: "Save Proforma Draft" and "Save & Configure Therapy Settings". Both save
// every section; a draft needs only what the database requires, and a complete record needs the rest.
// The page reads its values back from the form state, so a failed save keeps what was typed.
// The admission number is generated when the child is first saved and never changes after that (D4).

export type IntakeFormState = IntakeDraft & { error: string; warnings: string[] };

const DATE_ONLY = /^(\d{4})-\d{2}-\d{2}$/;
const MAX_ADMISSION_ATTEMPTS = 3;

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

// The next admission number for a new child. The year is the year of the date of admission, or this year
// while that date is still missing or unreadable.
async function generatedAdmissionCode(enrolledOn: string, today: string): Promise<string> {
  const year = Number(DATE_ONLY.exec(enrolledOn)?.[1] ?? today.slice(0, 4));
  const existing = await prisma.child.findMany({
    where: { code: { startsWith: admissionYearPrefix(year) } },
    select: { code: true },
  });
  return nextAdmissionCode(year, existing.map((child) => child.code));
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
          code: true,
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
  // The admission number is the one already on the record, or generated below for a new child.
  draft.code = row?.code ?? "";
  const fail = (error: string, warnings: string[] = []) => failed({ ...draft, code: row ? draft.code : "" }, error, warnings);

  const [branches, diagnoses, therapies, specialists] = await Promise.all([
    prisma.branch.findMany({ select: { id: true, name: true, active: true } }),
    prisma.diagnosis.findMany({ select: { id: true, active: true, isOther: true } }),
    prisma.therapy.findMany({ select: { id: true, name: true, active: true, isOther: true } }),
    prisma.user.findMany({ where: { role: "SPECIALIST", active: true }, select: { id: true } }),
  ]);
  const catalogue = {
    branches,
    diagnoses,
    therapies,
    specialistIds: [...specialists.map((person) => person.id), ...(row ? [row.specialistId] : [])],
    current: {
      branchId: row?.branchId ?? "",
      diagnosisIds: row?.diagnoses.map((link) => link.diagnosisId) ?? [],
      therapyIds: row?.therapies.map((enrolment) => enrolment.therapyId) ?? [],
    },
  };
  const today = calendarDate(new Date(), getAppTimezone());

  let childId = "";
  for (let attempt = 1; ; attempt += 1) {
    if (!row) {
      draft.code = await generatedAdmissionCode(draft.enrolledOn, today);
    }
    const review = reviewIntake(draft, mode, today, catalogue);
    if (review.error) {
      return fail(review.error, review.warnings);
    }
    try {
      const result = await prisma.$transaction((tx) =>
        writeIntake(tx, {
          actorId: user.id,
          mode,
          childId: row ? id : null,
          value: review.value,
          currentMonth: `${today.slice(0, 7)}-01`,
        }),
      );
      if (result.error) {
        return fail(result.error, review.warnings);
      }
      childId = result.childId;
      break;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // Another admission took the same number at the same moment: generate the next one and try again.
        if (!row && attempt < MAX_ADMISSION_ATTEMPTS) {
          continue;
        }
        return fail("A child with this ID or UDID already exists.", review.warnings);
      }
      throw error;
    }
  }

  // A complete record goes on to Profile & Therapy Settings, which is the next step. A draft stays on the proforma.
  if (mode === "complete") {
    redirect(`/children/${childId}/settings?notice=${encodeURIComponent("Proforma complete.")}`);
  }
  redirect(`/children/${childId}?notice=${encodeURIComponent("Proforma draft saved.")}`);
}
