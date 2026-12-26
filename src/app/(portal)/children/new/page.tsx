import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/server/auth/guards";
import type { ChildFormState } from "@/server/children/actions";
import { assignmentChoices } from "@/server/children/query";
import { ChildForm } from "../child-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add a child" };

const initial: ChildFormState = {
  error: "",
  code: "",
  name: "",
  dateOfBirth: "",
  enrolledOn: "",
  status: "ACTIVE",
  retained: true,
  specialistId: "",
  branchId: "",
  therapyIds: [],
  pairings: [],
};

export default async function NewChildPage() {
  const user = await requireRole(["ADMIN", "SPECIALIST"]);
  const { specialists, branches, therapists, therapies } = await assignmentChoices();

  // A specialist who enrols a child becomes that child's specialist.
  const lockedSpecialist = user.role === "SPECIALIST" ? { id: user.id, name: user.name } : undefined;

  return (
    <div className="stack">
      <Link className="back" href="/children">
        Children
      </Link>
      <div>
        <h1>Add a child</h1>
        <p className="lede">
          {lockedSpecialist
            ? "You become this child's specialist. Choose the branch, then the therapies the child is enrolled for and the therapist for each one."
            : "Choose the branch, then the child specialist. Tick the therapies the child is enrolled for, then choose the therapist for each one."}
        </p>
      </div>
      {!lockedSpecialist && specialists.length === 0 ? (
        <div className="panel">
          <p>Add an active child specialist account before enrolling a child.</p>
        </div>
      ) : branches.length === 0 ? (
        <div className="panel">
          <p>Add an active branch before enrolling a child. Branches are on the Branches screen.</p>
        </div>
      ) : (
        <ChildForm
          specialists={specialists}
          branches={branches}
          therapists={therapists}
          therapies={therapies}
          initial={initial}
          lockedSpecialist={lockedSpecialist}
        />
      )}
    </div>
  );
}
