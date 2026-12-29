"use client";

import { useState } from "react";
import { ProgressTrack } from "@/components/shell/progress-track";
import { StatusPill } from "@/components/shell/status-pill";
import type { StatusVariant } from "@/components/shell/status";
import {
  goalStatusFor,
  planProgress,
  stepPercent,
  type GoalStatus,
  type ProgressThresholds,
} from "@/server/plans/progress";
import { saveGoalProgress } from "@/server/plans/progress-actions";

// The tracking view of an active plan (Active Monthly Tracking mockup). Each goal's percent is recorded in 10%
// steps with a note. Every change is saved as it is made. The status comes from the percent, and the plan's
// average and achieved count are worked out from the goals as they stand on the screen.

export type TrackedGoal = {
  id: string;
  title: string;
  custom: boolean;
  baselinePercent: number;
  percent: number | null;
  note: string;
};
export type TrackedSession = { sessionId: string; serviceName: string; therapistName: string; goals: TrackedGoal[] };

type GoalState = {
  percent: number | null;
  note: string;
  savedNote: string;
  savedAt: string;
  saving: boolean;
  error: string;
};

const STATUS_LABEL: Record<GoalStatus, string> = {
  ACHIEVED: "Achieved",
  IN_PROGRESS: "In Progress",
  WITH_SUPPORT: "With Support",
};

const STATUS_VARIANT: Record<GoalStatus, StatusVariant> = {
  ACHIEVED: "achieved",
  IN_PROGRESS: "in-progress",
  WITH_SUPPORT: "with-support",
};

const TRACK_VARIANT: Record<GoalStatus, "achieved" | "in-progress" | "with-support"> = {
  ACHIEVED: "achieved",
  IN_PROGRESS: "in-progress",
  WITH_SUPPORT: "with-support",
};

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function PlanTracking({
  heading,
  thresholds,
  sessions,
}: {
  heading: string;
  thresholds: ProgressThresholds;
  sessions: TrackedSession[];
}) {
  const [active, setActive] = useState(0);
  const [states, setStates] = useState<Record<string, GoalState>>(() =>
    Object.fromEntries(
      sessions.flatMap((session) =>
        session.goals.map((goal) => [
          goal.id,
          { percent: goal.percent, note: goal.note, savedNote: goal.note, savedAt: "", saving: false, error: "" },
        ]),
      ),
    ),
  );

  const allGoals = sessions.flatMap((session) => session.goals);
  const summary = planProgress(
    allGoals.map((goal) => ({ percent: states[goal.id]?.percent ?? null })),
    thresholds,
  );

  // Saves one goal. The screen shows the new value at once, and puts the old one back if the save is refused.
  async function save(goal: TrackedGoal, percent: number | null, note: string) {
    const previous = states[goal.id];
    setStates((current) => ({
      ...current,
      [goal.id]: { ...current[goal.id], percent, note, saving: true, error: "" },
    }));
    const result = await saveGoalProgress(goal.id, percent, note);
    setStates((current) => {
      const now = current[goal.id];
      if (result.error) {
        return {
          ...current,
          [goal.id]: { ...now, percent: previous?.percent ?? null, note: previous?.note ?? "", saving: false, error: result.error },
        };
      }
      return {
        ...current,
        [goal.id]: { ...now, savedNote: note, savedAt: result.savedAt, saving: false, error: "" },
      };
    });
  }

  function press(goal: TrackedGoal, delta: -10 | 10) {
    const state = states[goal.id];
    const shown = state?.percent ?? goal.baselinePercent;
    void save(goal, stepPercent(shown, delta), state?.note ?? "");
  }

  return (
    <div className="stack">
      <div className="setup-columns">
        <div className="setup-panel">
          <p className="hint">Overall average</p>
          <p className="kpi-value kpi-value--primary">{summary.average === null ? "Not yet reported" : `${summary.average}%`}</p>
        </div>
        <div className="setup-panel">
          <p className="hint">Goals achieved</p>
          <p className="kpi-value kpi-value--success">
            {summary.achieved} / {summary.total}
          </p>
        </div>
      </div>

      <div className="setup-tabs" role="tablist" aria-label="Enrolled services">
        {sessions.map((session, index) => (
          <button
            key={session.sessionId}
            type="button"
            role="tab"
            aria-selected={index === active}
            className={index === active ? "setup-tab setup-tab--active" : "setup-tab"}
            onClick={() => setActive(index)}
          >
            {session.serviceName} ({session.goals.length})
          </button>
        ))}
      </div>

      {sessions.map((session, index) => (
        <section key={session.sessionId} role="tabpanel" hidden={index !== active} className="setup-pane">
          <p className="hint">Therapist: {session.therapistName}</p>
          {session.goals.length === 0 ? (
            <p className="hint">No goals chosen for {session.serviceName} this month. Add them below.</p>
          ) : null}
          {session.goals.map((goal) => {
            const state = states[goal.id];
            const shown = state?.percent ?? goal.baselinePercent;
            const status = goalStatusFor(state?.percent ?? null, thresholds);
            return (
              <article key={goal.id} className="panel form">
                <div className="goal-head">
                  <h3>
                    {goal.title}
                    <StatusPill variant={goal.custom ? "custom" : "catalog"}>{goal.custom ? "Custom" : "Catalog"}</StatusPill>
                    <span className="hint">Baseline: {goal.baselinePercent}%</span>
                  </h3>
                  {status ? (
                    <StatusPill variant={STATUS_VARIANT[status]}>Status: {STATUS_LABEL[status]}</StatusPill>
                  ) : (
                    <StatusPill variant="inactive">Not reported</StatusPill>
                  )}
                </div>
                <div className="goal-progress">
                  <span className="goal-progress-label">Progress:</span>
                  <div className="goal-progress-track">
                    <ProgressTrack
                      percent={shown}
                      variant={status ? TRACK_VARIANT[status] : "in-progress"}
                      label={`Progress for ${goal.title}`}
                    />
                  </div>
                  <div className="goal-progress-controls">
                    <button
                      type="button"
                      className="button secondary"
                      aria-label={`Decrease progress for ${goal.title} by 10%`}
                      disabled={state?.saving || shown <= 0}
                      onClick={() => press(goal, -10)}
                    >
                      -10%
                    </button>
                    <output aria-live="polite">{shown}%</output>
                    <button
                      type="button"
                      className="button secondary"
                      aria-label={`Increase progress for ${goal.title} by 10%`}
                      disabled={state?.saving || shown >= 100}
                      onClick={() => press(goal, 10)}
                    >
                      +10%
                    </button>
                  </div>
                </div>
                <label>
                  Specialist note
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={state?.note ?? ""}
                    onChange={(event) =>
                      setStates((current) => ({
                        ...current,
                        [goal.id]: { ...current[goal.id], note: event.target.value },
                      }))
                    }
                    onBlur={() => {
                      if (state && state.note !== state.savedNote) {
                        void save(goal, state.percent, state.note);
                      }
                    }}
                  />
                </label>
                <p className="hint" aria-live="polite">
                  {state?.saving
                    ? "Saving…"
                    : state?.error
                      ? ""
                      : state?.savedAt
                        ? `Saved at ${clock(state.savedAt)}`
                        : "Not saved yet"}
                </p>
                {state?.error ? (
                  <p className="error" role="alert">
                    {state.error}
                  </p>
                ) : null}
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
