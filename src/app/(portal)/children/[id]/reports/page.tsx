import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { planMonthsForChild } from "@/server/plans/query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress reports" };

// The step tab "Progress Reports" opens the most recent locked month. Until a month is locked there is nothing to
// report on, and the page says so.
export default async function ChildReportsIndex({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(["SPECIALIST"]);
  const { id } = await params;
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }
  const base = `/children/${encodeURIComponent(child.id)}`;
  const locked = (await planMonthsForChild(child.id)).find((plan) => plan.status === "LOCKED");
  if (locked) {
    redirect(`${base}/reports/${locked.month}`);
  }
  return (
    <div className="stack">
      <ChildWorkspaceHeader
        role={user.role}
        childId={child.id}
        name={child.name}
        admissionNo={child.code}
        age={ageLabel(child.dateOfBirth.toISOString().slice(0, 10), calendarDate(new Date(), getAppTimezone()))}
        branch={child.branch.name}
        active={child.status === "ACTIVE"}
        current="progress"
        completed={completedSteps(child)}
      />
      <div className="panel form">
        <p>
          There is no finished month to report on yet. A report is written from a month&apos;s final results, so finalise
          the month on the therapy plan first.
        </p>
        <Link className="button" href={`${base}/plans`}>
          Go to the therapy plan
        </Link>
      </div>
    </div>
  );
}
