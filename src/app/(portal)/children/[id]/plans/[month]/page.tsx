import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageStatus } from "@/components/admin/manage-table";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { goalsForPlan, pairingsForChild, planForChild } from "@/server/plans/query";
import { monthFromRoute, monthLabel, monthStartOf } from "@/server/plans/rules";
import { approvePlan, createPlan, pausePlan, resumePlan } from "@/server/plans/actions";
import { PlanSetupForm } from "../../../plan-setup-form";
import { StatusPill } from "@/components/shell/status-pill";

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
  const [pairings, library] = await Promise.all([
    pairingsForChild(child.id),
    plan ? goalsForPlan([...new Set(plan.sessions.map((session) => session.therapy.id))], plan.id) : [],
  ]);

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
      />
      <h2>Therapy plan · {heading}</h2>
      {plan ? (
        <div className="plan-status">
          {plan.status === "DRAFT" ? <StatusPill variant="draft">Draft (setup)</StatusPill> : null}
          {plan.status === "ACTIVE" ? <StatusPill variant="active">Active</StatusPill> : null}
          {plan.status === "PAUSED" ? <StatusPill variant="paused">Paused</StatusPill> : null}
          {plan.status === "DRAFT" ? (
            <form action={approvePlan}>
              <input type="hidden" name="planId" value={plan.id} />
              <button className="button" type="submit">Activate plan</button>
            </form>
          ) : null}
          {plan.status === "ACTIVE" ? (
            <form action={pausePlan}>
              <input type="hidden" name="planId" value={plan.id} />
              <button className="button secondary" type="submit">Pause plan</button>
            </form>
          ) : null}
          {plan.status === "PAUSED" ? (
            <form action={resumePlan}>
              <input type="hidden" name="planId" value={plan.id} />
              <button className="button" type="submit">Resume plan</button>
            </form>
          ) : null}
        </div>
      ) : null}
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
      ) : plan.status !== "DRAFT" ? (
        <div className="stack">
          <p className="hint">This plan is approved and locked, so it cannot be changed.</p>
          {plan.sessions.map((session) => {
            const therapist = pairings.find((pairing) => pairing.userId === session.therapistId)?.user.name;
            return (
              <section className="panel" key={session.id}>
                <h2>{session.therapy.name}</h2>
                <p>Therapist: {session.therapistId ? (therapist ?? "Assigned") : "Not chosen"}</p>

                {session.goals.length === 0 ? (
                  <p className="hint">No goals placed.</p>
                ) : (
                  <ul>
                    {session.goals.map((goal, index) => (
                      <li key={index}>{goal.title}</li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <PlanSetupForm
          planId={plan.id}
          heading={heading}

          sessions={plan.sessions.map((session) => {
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
            };
          })}
        />
      )}
    </div>
  );
}
