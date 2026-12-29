import { StatusPill } from "@/components/shell/status-pill";
import { goalStatusFor, planProgress, type ProgressThresholds } from "@/server/plans/progress";
import { GOAL_STATUS_LABEL, GOAL_STATUS_VARIANT } from "./goal-status";
import type { TrackedSession } from "./plan-tracking";

// A plan that cannot be changed: a paused plan, or a month locked at rollover.
export function PlanReadOnly({ sessions, thresholds }: { sessions: TrackedSession[]; thresholds: ProgressThresholds }) {
  const summary = planProgress(sessions.flatMap((session) => session.goals), thresholds);
  return (
    <div className="stack">
      <p>
        Overall average: <strong>{summary.average === null ? "Not reported" : `${summary.average}%`}</strong> · Goals
        achieved: <strong>{summary.achieved} / {summary.total}</strong> · Reported: {summary.reported} of {summary.total}
      </p>
      {sessions.map((session) => (
        <section className="panel" key={session.sessionId}>
          <h2>{session.serviceName}</h2>
          <p>Therapist: {session.therapistName}</p>
          {session.goals.length === 0 ? (
            <p className="hint">No goals placed.</p>
          ) : (
            <ul>
              {session.goals.map((goal) => {
                const status = goalStatusFor(goal.percent, thresholds);
                return (
                  <li key={goal.id}>
                    {goal.title} · {goal.percent === null ? "not reported" : `${goal.percent}%`} (baseline{" "}
                    {goal.baselinePercent}%){" "}
                    {status ? (
                      <StatusPill variant={GOAL_STATUS_VARIANT[status]}>{GOAL_STATUS_LABEL[status]}</StatusPill>
                    ) : null}
                    {goal.note ? <p className="hint">{goal.note}</p> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
