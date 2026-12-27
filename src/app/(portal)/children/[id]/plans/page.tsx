import { notFound, redirect } from "next/navigation";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { latestPlanMonth } from "@/server/plans/query";
import { monthStartOf } from "@/server/plans/rules";

// The step tab "Monthly Therapy Plans" and the roster open the child's most recent plan. A child with no plan yet
// opens the current month, where the plan can be created.
export const dynamic = "force-dynamic";

export default async function ChildPlansIndex({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(["SPECIALIST"]);
  const { id } = await params;
  // A child that is not visible to this specialist is not found, before any plan is read.
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }
  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));
  if (!currentMonth) {
    throw new Error("The current date could not be read for the therapy plan.");
  }
  const month = (await latestPlanMonth(child.id)) ?? currentMonth.slice(0, 7);
  redirect(`/children/${encodeURIComponent(id)}/plans/${month}`);
}
