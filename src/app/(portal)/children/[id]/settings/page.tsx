import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { getAppTimezone } from "@/lib/env";
import { requireUser } from "@/server/auth/guards";
import { canManageChildren } from "@/server/children/access";
import { unpairedUserIds, type Pairing } from "@/server/children/eligibility";
import { ageLabel, calendarDate, formatChildDate } from "@/server/children/profile";
import { assignmentChoices, visibleChild } from "@/server/children/query";
import type { SettingsFormState } from "@/server/children/settings-actions";
import { SettingsForm, type SettingsService } from "../../settings-form";

export const dynamic = "force-dynamic";

const NOTICES = ["Settings saved."];

type SettingsPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
};

export async function generateMetadata({ params }: SettingsPageProps): Promise<Metadata> {
  const user = await requireUser();
  const { id } = await params;
  const child = await visibleChild(user, id);
  return { title: child ? `Settings · ${child.name}` : "Settings" };
}

function dateValue(value: Date): string {
  return value.toISOString().slice(0, 10);
}

// The therapy settings are for administrators and the child's specialist. Therapists have no settings.
export default async function ChildSettingsPage({ params, searchParams }: SettingsPageProps) {
  const user = await requireUser();
  if (!canManageChildren(user.role)) {
    notFound();
  }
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
  const therapyIds = child.therapies.map((enrolment) => enrolment.therapy.id);
  const pairings: Pairing[] = child.therapies.flatMap((enrolment) =>
    enrolment.therapists.map((link) => ({ therapyId: enrolment.therapy.id, userId: link.user.id })),
  );
  const assignedIds = child.assignments.map((assignment) => assignment.userId);
  const choices = await assignmentChoices({
    specialistId: child.specialistId,
    branchId: child.branch.id,
    therapistIds: assignedIds,
    therapyIds,
    pairings,
  });

  // One therapist per service (decision D3). Offered: those qualified in the child's branch, plus anyone
  // already paired with the service, so a current choice stays visible until it is changed.
  const services: SettingsService[] = choices.therapies.map((therapy) => {
    const enrolled = therapyIds.includes(therapy.id);
    const paired = pairings.filter((pairing) => pairing.therapyId === therapy.id).map((pairing) => pairing.userId);
    return {
      id: therapy.id,
      name: therapy.name,
      active: therapy.active,
      enrolled,
      therapists: enrolled
        ? choices.therapists
            .filter(
              (person) =>
                paired.includes(person.id) ||
                (person.active && person.branchId === child.branch.id && person.therapyIds.includes(therapy.id)),
            )
            .map((person) => ({ id: person.id, name: person.name, active: person.active }))
        : [],
    };
  });

  const unpaired = unpairedUserIds(assignedIds, pairings);
  const initial: SettingsFormState = { error: "", specialistId: child.specialistId, pairings };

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
        current="settings"
      />
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <SettingsForm
        initial={initial}
        childId={child.id}
        specialists={choices.specialists}
        lockedSpecialist={user.role === "SPECIALIST" ? { id: child.specialistId, name: child.specialist.name } : undefined}
        branchName={child.branch.name}
        admittedOn={formatChildDate(dateValue(child.enrolledOn), timeZone)}
        cadenceLabel={
          child.trackingCadence === "MONTHLY"
            ? "Monthly (MVP default): every therapy plan tracks progress monthly, in 10% steps from 0% to 100%."
            : child.trackingCadence
        }
        diagnoses={child.diagnoses.map((link) => ({ name: link.diagnosis.name, active: link.diagnosis.active }))}
        services={services}
        unassigned={child.assignments
          .filter((assignment) => unpaired.includes(assignment.userId))
          .map((assignment) => assignment.user.name)}
      />
    </div>
  );
}
