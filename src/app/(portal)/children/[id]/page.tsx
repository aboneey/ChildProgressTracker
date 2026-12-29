import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/guards";
import type { IntakeFormState } from "@/server/children/intake-actions";
import { getAppTimezone } from "@/lib/env";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { intakeChoices, visibleChild } from "@/server/children/query";
import { canManageChildren } from "@/server/children/access";
import { decryptField } from "@/server/children/field-crypto";
import { IntakeForm } from "../intake-form";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";

export const dynamic = "force-dynamic";

const NOTICES = ["Child saved.", "Child enrolled.", "Proforma draft saved.", "Proforma complete."];

type ChildPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
};

export async function generateMetadata({ params }: ChildPageProps): Promise<Metadata> {
  const user = await requireUser();
  const { id } = await params;
  const child = await visibleChild(user, id);
  return { title: child ? child.name : "Child" };
}

function dateValue(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export default async function ChildPage({ params, searchParams }: ChildPageProps) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;
  const notice = NOTICES.includes(query.notice ?? "") ? (query.notice ?? "") : "";
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }

  const today = calendarDate(new Date(), getAppTimezone());
  const born = dateValue(child.dateOfBirth);
  const enrolled = dateValue(child.enrolledOn);
  const therapyIds = child.therapies.map((enrolment) => enrolment.therapy.id);

  // The proforma is for administrators and the child's specialist. Sensitive values are decrypted only here.
  const intake = canManageChildren(user.role)
    ? await intakeChoices({
        specialistId: child.specialistId,
        branchId: child.branch.id,
        diagnosisIds: child.diagnoses.map((link) => link.diagnosisId),
        therapyIds,
      })
    : null;
  const proformaInitial: IntakeFormState | null = intake
    ? {
        error: "",
        warnings: [],
        code: child.code,
        name: child.name,
        dateOfBirth: born,
        enrolledOn: enrolled,
        status: child.status,
        retained: child.retained,
        specialistId: child.specialistId,
        branchId: child.branch.id,
        fatherName: child.fatherName ?? "",
        motherName: child.motherName ?? "",
        contactNumber: decryptField(child.contactNumber) ?? "",
        address: decryptField(child.address) ?? "",
        udidNumber: decryptField(child.udidNumber) ?? "",
        diagnosisIds: child.diagnoses.map((link) => link.diagnosisId),
        otherDiagnosisText: child.otherDiagnosisText ?? "",
        therapyIds,
        otherServiceChosen: child.otherServiceText !== null,
        otherServiceText: child.otherServiceText ?? "",
      }
    : null;

  return (
    <div className="stack">
      <ChildWorkspaceHeader
        role={user.role}
        childId={child.id}
        name={child.name}
        admissionNo={child.code}
        age={ageLabel(born, today)}
        branch={child.branch.name}
        active={child.status === "ACTIVE"}
        current="proforma"
        completed={completedSteps(child)}
      />
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      {intake && proformaInitial ? (
        <section id="proforma" className="stack">
          <h2>Student proforma</h2>
          <IntakeForm
            childId={child.id}
            initial={proformaInitial}
            today={today}
            specialists={intake.specialists}
            lockedSpecialist={user.role === "SPECIALIST" ? { id: user.id, name: user.name } : undefined}
            branches={intake.branches}
            diagnoses={intake.diagnoses}
            therapies={intake.therapies}
          />
        </section>
      ) : null}
    </div>
  );
}
