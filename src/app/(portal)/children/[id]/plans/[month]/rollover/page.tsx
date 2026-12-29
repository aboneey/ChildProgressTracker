import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ManageStatus } from "@/components/admin/manage-table";
import { KpiCard } from "@/components/shell/kpi-card";
import { StatusPill } from "@/components/shell/status-pill";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { planForChild } from "@/server/plans/query";
import { reviewRollover, rolloverFingerprint, rolloverTarget } from "@/server/plans/rollover";
import { finalizeMonth } from "@/server/plans/rollover-actions";
import { loadRollover } from "@/server/plans/rollover-data";
import { monthFromRoute, monthLabel, monthStartOf } from "@/server/plans/rules";
import { GOAL_STATUS_LABEL, GOAL_STATUS_VARIANT } from "../../../../goal-status";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Finalise month" };

// The month-end review (Month End Rollover mockup): what happens to each goal, before the month is locked.
export default async function RolloverPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; month: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireRole(["SPECIALIST"]);
  const { id, month } = await params;
  const query = await searchParams;
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }
  const today = calendarDate(new Date(), getAppTimezone());
  const currentMonth = monthStartOf(today);
  if (!currentMonth) {
    throw new Error("The current date could not be read for the rollover.");
  }
  const monthStart = monthFromRoute(month);
  if (!monthStart) {
    notFound();
  }
  const plan = await planForChild(child.id, monthStart);
  const data = plan ? await loadRollover(prisma, plan.id) : null;
  if (!plan || !data) {
    notFound();
  }

  const planHref = `/children/${encodeURIComponent(child.id)}/plans/${month}`;
  const refusal = reviewRollover(plan.status, monthStart, currentMonth);
  const thisMonth = monthLabel(monthStart);
  const target = rolloverTarget(monthStart, currentMonth);
  const nextMonth = monthLabel(target);
  const nextPlan = await planForChild(child.id, target);
  const opensNext =
    child.status === "ACTIVE" && child.therapies.length > 0 && (!nextPlan || nextPlan.status === "DRAFT");
  const { rows, suggestions, goals } = data;
  const serviceOf = new Map(plan.sessions.map((session) => [session.therapy.id, session.therapy.name]));
  const carried = rows.filter((row) => row.outcome === "carry").length;
  const graduated = rows.filter((row) => row.outcome === "graduate").length;
  const unreported = rows.filter((row) => row.goal.percent === null).length;

  return (
    <div className="stack">
      <ChildWorkspaceHeader
        role={user.role}
        childId={child.id}
        name={child.name}
        admissionNo={child.code}
        age={ageLabel(child.dateOfBirth.toISOString().slice(0, 10), today)}
        branch={child.branch.name}
        active={child.status === "ACTIVE"}
        current="plans"
        completed={completedSteps(child)}
      />
      <h2>{opensNext ? `Finalise ${thisMonth} and open ${nextMonth}` : `Finalise ${thisMonth}`}</h2>
      <ManageStatus error={query.error} />
      {refusal ? (
        <div className="panel">
          <p>{refusal}</p>
          <Link className="button secondary" href={planHref}>
            Back to the plan
          </Link>
        </div>
      ) : (
        <form action={finalizeMonth} className="stack">
          <input type="hidden" name="planId" value={plan.id} />
          <input type="hidden" name="seen" value={rolloverFingerprint(goals)} />
          {!opensNext ? (
            <p className="hint">
              {child.status !== "ACTIVE"
                ? "The child is inactive, so the month is locked and no new plan is opened."
                : child.therapies.length === 0
                  ? "The child has no enrolled services, so the month is locked and no new plan is opened."
                  : `The plan for ${nextMonth} is already activated, so its goals are not changed.`}
            </p>
          ) : nextPlan ? (
            <p className="hint">A draft for {nextMonth} already exists. Its goals are kept, and these are added to it.</p>
          ) : null}
          {monthStart === currentMonth ? (
            <p className="hint">{thisMonth} has not ended yet. Once it is locked, no more progress can be recorded in it.</p>
          ) : null}
          {unreported > 0 ? (
            <p className="error" role="status">
              {unreported === 1 ? "1 goal has" : `${unreported} goals have`} no progress reported for {thisMonth}. This
              cannot be filled in after the month is locked.
            </p>
          ) : null}
          <div className="kpi-grid">
            <KpiCard label="Carried forward" value={`${carried} ${carried === 1 ? "goal" : "goals"}`} tone="primary" />
            <KpiCard label="Achieved" value={`${graduated} ${graduated === 1 ? "goal" : "goals"}`} tone="success" />
            <KpiCard label="Next-step suggestions" value={String(suggestions.length)} tone="warning" />
          </div>
          <div className="table-wrap">
            <table className="manage-table">
              <caption className="sr-only">What happens to each goal</caption>
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Goal</th>
                  <th scope="col">{thisMonth}</th>
                  <th scope="col">Next step</th>
                  <th scope="col">New baseline</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.goal.id}>
                    <td data-label="Service">{serviceOf.get(row.goal.therapyId)}</td>
                    <td data-label="Goal">{row.goal.title}</td>
                    <td data-label="Outcome">
                      {row.status ? (
                        <StatusPill variant={GOAL_STATUS_VARIANT[row.status]}>
                          {row.goal.percent}% {GOAL_STATUS_LABEL[row.status]}
                        </StatusPill>
                      ) : (
                        <StatusPill variant="inactive">Not reported</StatusPill>
                      )}
                    </td>
                    <td data-label="Next step">
                      {row.outcome === "carry" ? "Carry forward" : null}
                      {row.outcome === "service-ended" ? "Not carried: service ended" : null}
                      {row.outcome === "graduate" ? (
                        <label className="rollover-choice">
                          <input type="checkbox" name="keep" value={row.goal.id} disabled={!opensNext} />
                          <span>Graduated. Tick to keep working on it</span>
                        </label>
                      ) : null}
                    </td>
                    <td data-label="New baseline">
                      {row.outcome === "carry"
                        ? `${row.nextBaseline}%`
                        : row.outcome === "graduate"
                          ? `${row.nextBaseline}% if kept`
                          : "–"}
                    </td>
                  </tr>
                ))}
                {suggestions.map((suggestion) => (
                  <tr key={suggestion.goalId}>
                    <td data-label="Service">{serviceOf.get(suggestion.therapyId)}</td>
                    <td data-label="Goal">{suggestion.title}</td>
                    <td data-label="Outcome">Suggested after “{suggestion.after}”</td>
                    <td data-label="Next step">
                      <label className="rollover-choice">
                        <input
                          type="checkbox"
                          name="add"
                          value={suggestion.goalId}
                          defaultChecked={opensNext}
                          disabled={!opensNext}
                        />
                        <span>Add to {nextMonth}</span>
                      </label>
                    </td>
                    <td data-label="New baseline">0% (new)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="intake-footer">
            <p className="intake-summary">Locking makes {thisMonth} read-only. This cannot be undone.</p>
            <div className="row-actions">
              <Link className="button secondary" href={planHref}>
                Cancel
              </Link>
              <button className="button rollover-submit" type="submit">
                {opensNext ? `Lock ${thisMonth} and open ${nextMonth} draft` : `Lock ${thisMonth}`}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
