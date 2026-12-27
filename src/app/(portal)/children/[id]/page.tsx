import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/guards";
import type { ChildFormState } from "@/server/children/actions";
import { getAppTimezone } from "@/lib/env";
import { ageLabel, calendarDate, formatChildDate } from "@/server/children/profile";
import { assignmentChoices, intakeChoices, visibleChild } from "@/server/children/query";
import { canManageChildren } from "@/server/children/access";
import { decryptField } from "@/server/children/field-crypto";
import type { IntakeFormState } from "@/server/children/intake-actions";
import { ChildForm } from "../child-form";
import { IntakeForm } from "../intake-form";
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

  const timeZone = getAppTimezone();
  const today = calendarDate(new Date(), timeZone);
  const born = dateValue(child.dateOfBirth);
  const enrolled = dateValue(child.enrolledOn);
  const age = ageLabel(born, today);
  const therapists = child.assignments.map((assignment) => assignment.user);
  const therapyIds = child.therapies.map((enrolment) => enrolment.therapy.id);
  const pairings = child.therapies.flatMap((enrolment) =>
    enrolment.therapists.map((link) => ({ therapyId: enrolment.therapy.id, userId: link.user.id })),
  );
  const pairedIds = new Set(pairings.map((pairing) => pairing.userId));
  const unpairedNames = therapists.filter((person) => !pairedIds.has(person.id)).map((person) => person.name);

  const initial: ChildFormState = {
    error: "",
    code: child.code,
    name: child.name,
    dateOfBirth: born,
    enrolledOn: enrolled,
    status: child.status,
    retained: child.retained,
    specialistId: child.specialistId,
    branchId: child.branch.id,
    therapyIds,
    pairings,
  };
  const intake = canManageChildren(user.role)
    ? await intakeChoices({
        specialistId: child.specialistId,
        branchId: child.branch.id,
        diagnosisIds: child.diagnoses.map((link) => link.diagnosisId),
        therapyIds,
      })
    : null;
  // Sensitive values are decrypted only for people who may manage the child, and only for this form.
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
        otherServiceText: child.otherServiceText ?? "",
      }
    : null;
  const choices = canManageChildren(user.role) ? await assignmentChoices({
    specialistId: child.specialistId,
    branchId: child.branch.id,
    therapistIds: therapists.map((person) => person.id),
    therapyIds,
    pairings,
  }) : null;

  return (
    <div className="stack">
      <ChildWorkspaceHeader
        role={user.role}
        childId={child.id}
        name={child.name}
        admissionNo={child.code}
        age={age}
        branch={child.branch.name}
        active={child.status === "ACTIVE"}
        current="proforma"
      />
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <dl className="facts panel">
        <div>
          <dt>Date of birth</dt>
          <dd>
            {formatChildDate(born, timeZone)}
            {age ? ` · ${age}` : ""}
          </dd>
        </div>
        <div>
          <dt>Enrolled</dt>
          <dd>{formatChildDate(enrolled, timeZone)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            {child.status === "ACTIVE"
              ? "Active"
              : child.retained
                ? "Inactive · kept on file"
                : "Inactive · marked for later removal"}
          </dd>
        </div>
        <div>
          <dt>Branch</dt>
          <dd>
            {child.branch.name}
            {child.branch.active ? "" : " · Deactivated"}
          </dd>
        </div>
        <div>
          <dt>Enrolled for</dt>
          <dd>
            {child.therapies.length === 0
              ? "No therapies yet"
              : child.therapies
                  .map((enrolment) => {
                    const name = enrolment.therapy.active
                      ? enrolment.therapy.name
                      : `${enrolment.therapy.name} · Deactivated`;
                    const people = enrolment.therapists.map((link) => link.user.name);
                    return people.length === 0 ? `${name} (no therapist yet)` : `${name} (${people.join(", ")})`;
                  })
                  .join("; ")}
          </dd>
        </div>
        <div>
          <dt>Child specialist</dt>
          <dd>
            {child.specialist.name}
            {child.specialist.active ? "" : " · Deactivated"}
          </dd>
        </div>
        <div>
          <dt>Therapists</dt>
          <dd>
            {therapists.length === 0
              ? "None assigned"
              : therapists
                  .map((person) => (person.active ? person.name : `${person.name} · Deactivated`))
                  .join(", ")}
          </dd>
        </div>
      </dl>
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
      {choices ? (
        <div id="settings">
        <ChildForm
          childId={child.id}
          specialists={choices.specialists}
          branches={choices.branches}
          lockedSpecialist={user.role === "SPECIALIST" ? { id: user.id, name: user.name } : undefined}
          therapists={choices.therapists}
          therapies={choices.therapies}
          initial={initial}
          unpairedNames={unpairedNames}
        />
              </div>
      ) : null}
    </div>
  );
}
