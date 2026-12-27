import { redirect } from "next/navigation";
import { getAppTimezone } from "@/lib/env";
import { calendarDate } from "@/server/children/profile";
import { monthFromRoute, monthStartOf } from "@/server/plans/rules";

// Older links to /children/[id]/plan?month=YYYY-MM now go to the plan's own address, /children/[id]/plans/[month].
export const dynamic = "force-dynamic";

export default async function OldPlanAddress({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));
  const month =
    query.month !== undefined && monthFromRoute(query.month) !== null ? query.month : (currentMonth ?? "").slice(0, 7);
  redirect(`/children/${encodeURIComponent(id)}/plans/${month}`);
}
