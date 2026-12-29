import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { getAppTimezone } from "@/lib/env";
import { requireUser } from "@/server/auth/guards";
import { canManageChildren } from "@/server/children/access";
import { unpairedUserIds, type Pairing } from "@/server/children/eligibility";
import { ageLabel, calendarDate, formatChildDate } from "@/server/children/profile";
import { assignmentChoices, visibleChild } from "@/server/children/query";
import type { SettingsFormState } from "@/server/children/settings-actions";
import { monthLabel, monthStartOf } from "@/server/plans/rules";
import { SettingsForm, type SettingsService } from "../../settings-form";

export const dynamic = "force-dynamic";

const NOTICES = ["Settings saved.", "Proforma complete."];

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

  // One therapist per enrolled service (decision D3). Offered: those qualified in the child's branch, plus
  // anyone already paired with the service, so a current choice stays visible until it is changed.
  const services: SettingsService[] = choices.therapies
    .filter((therapy) => therapyIds.includes(therapy.id))
    .map((therapy) => {
      const paired = pairings.filter((pairing) => pairing.therapyId === therapy.id).map((pairing) => pairing.userId);
      return {
        id: therapy.id,
        name: therapy.name,
        active: therapy.active,
        therapists: choices.therapists
          .filter(
            (person) =>
              paired.includes(person.id) ||
              (person.active && person.branchId === child.branch.id && person.therapyIds.includes(therapy.id)),
          )
          .map((person) => ({ id: person.id, name: person.name, active: person.active })),
      };
    });

  const unpaired = unpairedUserIds(assignedIds, pairings);
  // The initial plan is created by the child's specialist, for the admission month (D7), once there is a service.
  const planBlockedReason =
    user.role !== "SPECIALIST"
      ? "Only the child's specialist can create the initial plan."
      : services.length === 0
        ? "Enrol the child for at least one service first."
        : "";
  const admissionMonth = monthStartOf(dateValue(child.enrolledOn)) ?? "";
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
        completed={completedSteps(child)}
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
        planMonthLabel={admissionMonth ? monthLabel(admissionMonth) : "the admission month"}
        planBlockedReason={planBlockedReason}

        diagnoses={child.diagnoses.map((link) => ({ name: link.diagnosis.name, active: link.diagnosis.active }))}
        services={services}
        unassigned={child.assignments
          .filter((assignment) => unpaired.includes(assignment.userId))
          .map((assignment) => assignment.user.name)}
      />
    </div>
  );
}
