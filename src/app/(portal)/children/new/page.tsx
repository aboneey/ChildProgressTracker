import type { Metadata } from "next";
import Link from "next/link";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { emptyIntakeDraft } from "@/server/children/intake";
import type { IntakeFormState } from "@/server/children/intake-actions";
import { intakeChoices } from "@/server/children/query";
import { calendarDate } from "@/server/children/profile";
import { IntakeForm } from "../intake-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New Student Admission" };

export default async function NewChildPage() {
  const user = await requireRole(["ADMIN", "SPECIALIST"]);
  const { specialists, branches, diagnoses, therapies } = await intakeChoices();
  const today = calendarDate(new Date(), getAppTimezone());

  // A specialist who admits a child becomes that child's specialist.
  const lockedSpecialist = user.role === "SPECIALIST" ? { id: user.id, name: user.name } : undefined;
  const initial: IntakeFormState = { ...emptyIntakeDraft(lockedSpecialist?.id), error: "", warnings: [] };

  return (
    <div className="stack">
      <Link className="back" href="/children">
        ← Children Directory
      </Link>
      <div>
        <h1>New Student Admission</h1>
        <p className="lede">
          Record the student proforma. Save a draft at any time; the therapy settings can be configured once the
          record is complete.
        </p>
      </div>
      {!lockedSpecialist && specialists.length === 0 ? (
        <div className="panel">
          <p>Add an active child specialist account before admitting a student.</p>
        </div>
      ) : branches.length === 0 ? (
        <div className="panel">
          <p>Add an active branch before admitting a student. Branches are on the Branches screen.</p>
        </div>
      ) : (
        <IntakeForm
          initial={initial}
          today={today}
          specialists={specialists}
          lockedSpecialist={lockedSpecialist}
          branches={branches}
          diagnoses={diagnoses}
          therapies={therapies}
        />
      )}
    </div>
  );
}
