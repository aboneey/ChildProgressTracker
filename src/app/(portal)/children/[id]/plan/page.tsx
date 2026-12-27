import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageStatus } from "@/components/admin/manage-table";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { goalsForPlan, pairingsForChild, planForChild } from "@/server/plans/query";
import { FOCUS_MAX, monthLabel, monthStartOf, planMonthFrom } from "@/server/plans/rules";
import { approvePlan, createPlan, pausePlan, resumePlan, savePlan } from "@/server/plans/actions";
import { StatusPill } from "@/components/shell/status-pill";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Therapy plan" };

export default async function TherapyPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string; month?: string }>;
}) {
  // Only the child's own specialist reaches this page. Administrators and therapists are refused.
  const user = await requireRole(["SPECIALIST"]);
  const { id } = await params;
  const query = await searchParams;

  // visibleChild limits a specialist to their own children, so anyone else gets "not found".
  const child = await visibleChild(user, id);
  if (!child) {
    notFound();
  }

  // The page shows the month in the address (for example the admission month), or the current month.
  const currentMonth = monthStartOf(calendarDate(new Date(), getAppTimezone()));
  if (!currentMonth) {
    throw new Error("The current date could not be read for the therapy plan.");
  }
  const monthStart = planMonthFrom(query.month, currentMonth);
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
              <button className="button" type="submit">Approve plan</button>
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
                <p>Focus: {session.focus ?? "None"}</p>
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
        <form action={savePlan} className="stack">
          <input type="hidden" name="planId" value={plan.id} />
          {plan.sessions.map((session) => {
            const choices = pairings.filter((pairing) => pairing.therapyId === session.therapy.id);
            const goals = library.filter((goal) => goal.therapyId === session.therapy.id);
            const placed = new Set(session.goals.flatMap((goal) => (goal.goalId ? [goal.goalId] : [])));
            const typed = session.goals.filter((goal) => goal.goalId === null).map((goal) => goal.title);
            const chosen = session.goals.length;
            return (
              <section className="panel form" key={session.id}>
                <input type="hidden" name="sessionId" value={session.id} />
                <h2>
                  {session.therapy.name}
                  {session.therapy.code ? <span className="code-tag"> {session.therapy.code}</span> : null}
                </h2>
                <label>
                  Therapist
                  <select name={`therapist_${session.id}`} defaultValue={session.therapistId ?? ""}>
                    <option value="">Not chosen yet</option>
                    {choices.map((choice) => (
                      <option key={choice.userId} value={choice.userId}>
                        {choice.user.name}
                        {choice.user.active ? "" : " · Deactivated"}
                      </option>
                    ))}
                  </select>
                </label>
                {choices.length === 0 ? (
                  <p className="hint">
                    No therapist works with {child.name} on this therapy yet. Choose one on the
                    child&apos;s page.
                  </p>
                ) : null}

                <details>
                  <summary>
                    Goals ({chosen} chosen)
                  </summary>
                  <div className="form">
                    {goals.length === 0 ? (
                      <p className="hint">
                        No goals for {session.therapy.name} yet. An administrator adds them on the
                        Therapies screen. You can type goals below in the meantime.
                      </p>
                    ) : (
                      <fieldset className="checks">
                        <legend>Goals from the list</legend>
                        {goals.map((goal) => (
                          <label key={goal.id}>
                            <input
                              type="checkbox"
                              name={`goal_${session.id}`}
                              value={goal.id}
                              defaultChecked={placed.has(goal.id)}
                            />
                            <span>
                              {goal.title}
                              {goal.active ? "" : " · Retired"}
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    )}
                    <label>
                      Goals not in the list <span className="hint">(one per line)</span>
                      <textarea
                        name={`custom_${session.id}`}
                        defaultValue={typed.join("\n")}
                        rows={3}
                      />
                    </label>
                  </div>
                </details>

                <label>
                  Focus for {heading}
                  <textarea
                    name={`focus_${session.id}`}
                    maxLength={FOCUS_MAX}
                    defaultValue={session.focus ?? ""}
                    rows={4}
                  />
                </label>
              </section>
            );
          })}
          <p className="hint">
            Draft. You can change this plan until it is approved; approval is not built yet.
          </p>
          <button className="button" type="submit">
            Save plan
          </button>
        </form>
      )}
    </div>
  );
}
