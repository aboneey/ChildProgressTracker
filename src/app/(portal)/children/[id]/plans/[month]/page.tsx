import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ManageStatus } from "@/components/admin/manage-table";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { StatusPill } from "@/components/shell/status-pill";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { goalsForPlan, lastSavedByGoal, pairingsForChild, planForChild, planMonthsForChild } from "@/server/plans/query";
import { monthFromRoute, monthLabel, monthStartOf } from "@/server/plans/rules";
import { recordedPercent, savedTimeLabel } from "@/server/plans/progress";
import { readProgressThresholds } from "@/server/plans/progress-config";
import { approvePlan, createPlan, pausePlan, resumePlan } from "@/server/plans/actions";
import { PlanSetupForm, type SetupSession } from "../../../plan-setup-form";
import { PlanTracking, type TrackedSession } from "../../../plan-tracking";
import { PlanReadOnly } from "../../../plan-read-only";
import { PlanMonthSelect } from "../../../plan-month-select";
import { PlanGoalsPanel } from "../../../plan-goals-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Therapy plan" };


export default async function TherapyPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; month: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  // Only the child's own specialist reaches this page. Administrators and therapists are refused.
  const user = await requireRole(["SPECIALIST"]);
  const { id, month } = await params;
  const query = await searchParams;

  // visibleChild limits a specialist to their own children, so anyone else gets "not found".
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }

  // The month comes from the address, for example the admission month. An address that is not a month is not found.
  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));
  if (!currentMonth) {
    throw new Error("The current date could not be read for the therapy plan.");
  }
  const monthStart = monthFromRoute(month);
  if (!monthStart) {
    notFound();
  }
  const isCurrentMonth = monthStart === currentMonth;
  const heading = monthLabel(monthStart);
  const age = ageLabel(child.dateOfBirth.toISOString().slice(0, 10), calendarDate(new Date(), getAppTimezone()));

  const plan = await planForChild(child.id, monthStart);
  const [pairings, library, thresholds, planMonths, lastSaved] = await Promise.all([
    pairingsForChild(child.id),
    plan ? goalsForPlan([...new Set(plan.sessions.map((session) => session.therapy.id))], plan.id) : [],
    readProgressThresholds(prisma),
    planMonthsForChild(child.id),
    lastSavedByGoal(plan ? plan.sessions.flatMap((session) => session.goals.map((goal) => goal.id)) : []),
  ]);

  // The month dropdown lists every month with a plan, with its status, and the month on screen.
  const months = new Map<string, string | null>(planMonths.map((entry) => [entry.month, entry.status]));
  for (const entry of [currentMonth.slice(0, 7), monthStart.slice(0, 7)]) {
    if (!months.has(entry)) {
      months.set(entry, null);
    }
  }
  const monthOptions = [...months.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([value]) => ({
      value,
      label: monthLabel(`${value}-01`),
    }));

  // The services of the plan, as the setup screen and the tracking view each show them.
  const setupSessions: SetupSession[] = plan
    ? plan.sessions.map((session) => {
        const choices = pairings.filter((pairing) => pairing.therapyId === session.therapy.id);
        return {
          sessionId: session.id,
          serviceName: session.therapy.name,
          therapistId: session.therapistId ?? "",
          choices: choices.map((choice) => ({
            userId: choice.userId,
            name: choice.user.name,
            active: choice.user.active,
          })),
          catalogue: library
            .filter((goal) => goal.therapyId === session.therapy.id)
            .map((goal) => ({ id: goal.id, title: goal.title, active: goal.active })),
          placedGoalIds: session.goals.flatMap((goal) => (goal.goalId ? [goal.goalId] : [])),
          typedGoals: session.goals.filter((goal) => goal.goalId === null).map((goal) => goal.title),
          baselines: Object.fromEntries(
            session.goals.map((goal) => [goal.goalId ?? goal.title, goal.baselinePercent]),
          ),
        };
      })
    : [];
  const savedAtFor = (goalId: string): string => {
    const at = lastSaved.get(goalId);
    return at ? savedTimeLabel(at, getAppTimezone()) : "";
  };
  const trackedSessions: TrackedSession[] = plan
    ? plan.sessions.map((session) => ({
        sessionId: session.id,
        serviceName: session.therapy.name,
        therapistName: session.therapistId
          ? (pairings.find((pairing) => pairing.userId === session.therapistId)?.user.name ?? "Assigned")
          : "Not chosen",
        goals: session.goals.map((goal) => ({
          id: goal.id,
          title: goal.title,
          custom: goal.goalId === null,
          baselinePercent: goal.baselinePercent,
          // A locked month is shown exactly as it was recorded.
          percent:
            plan.status === "LOCKED"
              ? goal.progressPercent
              : recordedPercent(goal.progressPercent, goal.baselinePercent),
          note: goal.progressNote ?? "",
          savedAt: savedAtFor(goal.id),
        })),
      }))
    : [];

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
        current="plans"
        completed={completedSteps(child)}
      />
      <div className="plan-heading">
        <h2>Therapy plan</h2>
        <PlanMonthSelect
          childId={child.id}
          selected={monthStart.slice(0, 7)}
          options={monthOptions}
        />
        <div className="plan-status">
          {!plan ? <StatusPill variant="inactive">No plan</StatusPill> : null}
          {plan?.status === "DRAFT" ? <StatusPill variant="draft">Draft (setup)</StatusPill> : null}
          {plan?.status === "ACTIVE" ? <StatusPill variant="active">Active</StatusPill> : null}
          {plan?.status === "PAUSED" ? <StatusPill variant="paused">Paused</StatusPill> : null}
          {plan?.status === "LOCKED" ? <StatusPill variant="inactive">Locked</StatusPill> : null}
          {plan?.status === "DRAFT" ? (
            <form action={approvePlan}>
              <input type="hidden" name="planId" value={plan.id} />
              <button className="button" type="submit">Activate plan</button>
            </form>
          ) : null}

          {plan?.status === "PAUSED" ? (
            <form action={resumePlan}>
              <input type="hidden" name="planId" value={plan.id} />
              <button className="button" type="submit">Resume plan</button>
            </form>
          ) : null}
        </div>
      </div>
      <ManageStatus error={query.error} notice={query.notice} />

      {!plan ? (
        <div className="panel form">
          <p>There is no plan for {heading} yet.</p>
          {child.therapies.length === 0 ? (
            <p className="hint">
              Enrol the child for at least one therapy on the child&apos;s page first. The plan has one
              session for each therapy.
            </p>
          ) : !isCurrentMonth ? (
            <p className="hint">Only the current month&apos;s plan can be created from this page.</p>
          ) : (
            <form action={createPlan} className="form">
              <input type="hidden" name="childId" value={child.id} />
              <button className="button" type="submit">
                Create plan for {heading}
              </button>
            </form>
          )}
        </div>
      ) : plan.status === "DRAFT" ? (
        <PlanSetupForm planId={plan.id} heading={heading} sessions={setupSessions} />
      ) : plan.status === "ACTIVE" ? (
        <div className="stack">
          <PlanTracking heading={heading} thresholds={thresholds} sessions={trackedSessions} />
          <PlanGoalsPanel
            summary={`${heading} • ${setupSessions.length} ${setupSessions.length === 1 ? "service" : "services"} • ${trackedSessions.reduce((sum, session) => sum + session.goals.length, 0)} goals`}
            footerActions={
              <>
                <form action={pausePlan}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <button className="button secondary" type="submit">
                    Pause plan
                  </button>
                </form>
                {monthStart <= currentMonth ? (
                  <Link className="button" href={`/children/${encodeURIComponent(child.id)}/plans/${month}/rollover`}>
                    Finalise month and roll over
                  </Link>
                ) : null}
              </>
            }
            editor={<PlanSetupForm mode="active" planId={plan.id} heading={heading} sessions={setupSessions} />}
          />
        </div>
      ) : (
        <div className="stack">
          <p className="hint">
            {plan.status === "LOCKED"
              ? `${heading} is locked. It is kept as a record and cannot be changed.`
              : "This plan is paused. Progress and goals cannot be changed until it is resumed."}
          </p>
          <PlanReadOnly sessions={trackedSessions} thresholds={thresholds} />
          {plan.status === "LOCKED" ? (
            <div className="row-actions">
              <Link className="button" href={`/children/${encodeURIComponent(child.id)}/reports/${month}`}>
                Open the progress report
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
