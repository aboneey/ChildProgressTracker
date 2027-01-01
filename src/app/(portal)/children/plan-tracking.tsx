"use client";

import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import { ProgressTrack } from "@/components/shell/progress-track";
import { StatusPill } from "@/components/shell/status-pill";
import {
  goalStatusFor,
  planProgress,
  recordedPercent,
  stepPercent,
  type ProgressThresholds,
} from "@/server/plans/progress";
import { saveGoalProgress, type ProgressSave } from "@/server/plans/progress-actions";
import { GOAL_STATUS_LABEL, GOAL_STATUS_VARIANT } from "./goal-status";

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
  /** When progress or the note was last saved, ready to show. Blank when it never was. */
  savedAt: string;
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

const NOT_CONFIRMED = "This change may not have been saved. Check your connection and try again.";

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
  // The goals whose note field was opened. It is closed at first, so the goals stay short.
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [states, setStates] = useState<Record<string, GoalState>>(() =>
    Object.fromEntries(
      sessions.flatMap((session) =>
        session.goals.map((goal) => [
          goal.id,
          { percent: goal.percent, note: goal.note, savedNote: goal.note, savedAt: goal.savedAt, saving: false, error: "" },
        ]),
      ),
    ),
  );

  const allGoals = sessions.flatMap((session) => session.goals);
  const summary = planProgress(
    allGoals.map((goal) => ({ percent: states[goal.id]?.percent ?? null })),
    thresholds,
  );

  // Saves one goal. The screen shows the new value at once, and puts the old percent back if the save is
  // refused or gets no answer. What was typed in the note stays, so it can be saved again.
  async function save(goal: TrackedGoal, percent: number | null, note: string) {
    const previous = states[goal.id];
    setStates((current) => ({
      ...current,
      [goal.id]: { ...current[goal.id], percent, note, saving: true, error: "" },
    }));
    let result: ProgressSave;
    try {
      result = await saveGoalProgress(goal.id, percent, note);
    } catch (error) {
      // A signed-out user is redirected by an error of Next's own, which must pass through.
      unstable_rethrow(error);
      result = { error: NOT_CONFIRMED, savedAt: "" };
    }
    setStates((current) => {
      const now = current[goal.id];
      if (result.error) {
        return {
          ...current,
          [goal.id]: { ...now, percent: previous?.percent ?? null, saving: false, error: result.error },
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
    void save(goal, recordedPercent(stepPercent(shown, delta), goal.baselinePercent), state?.note ?? "");
  }

  // Leaving the field saves the note, so closing it only has to save when that save was refused.
  function toggleNote(goal: TrackedGoal, open: boolean) {
    const state = states[goal.id];
    if (open && state && state.note !== state.savedNote && !state.saving) {
      void save(goal, state.percent, state.note);
    }
    setOpenNotes((current) => ({ ...current, [goal.id]: !open }));
  }

  return (
    <div className="stack">
      <div className="plan-summary">
        <div className="kpi-card">
          <p className="kpi-label">Overall avg</p>
          <p className="kpi-value kpi-value--primary">{summary.average === null ? "Not yet reported" : `${summary.average}%`}</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Goals achieved</p>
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
            // A note that is not saved yet stays open, so a refused save never hides what was typed.
            const noteOpen = Boolean(openNotes[goal.id]) || (state?.note ?? "") !== (state?.savedNote ?? "");
            const noteAction = noteOpen ? "Done" : state?.savedNote ? "Edit note" : "Add note";
            return (
              <article key={goal.id} className="panel form">
                <div className="goal-head">
                  <h3>
                    {goal.title}
                    <StatusPill variant={goal.custom ? "custom" : "catalog"}>{goal.custom ? "Custom" : "Catalog"}</StatusPill>
                    <span className="hint">Baseline: {goal.baselinePercent}%</span>
                  </h3>
                  {status ? (
                    <StatusPill variant={GOAL_STATUS_VARIANT[status]}>Status: {GOAL_STATUS_LABEL[status]}</StatusPill>
                  ) : (
                    <StatusPill variant="inactive">Not reported</StatusPill>
                  )}
                </div>
                <div className="goal-progress">
                  <span className="goal-progress-label">Progress:</span>
                  <div className="goal-progress-track">
                    <ProgressTrack
                      percent={shown}
                      variant={status ? GOAL_STATUS_VARIANT[status] : "in-progress"}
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
                {noteOpen ? (
                  <label>
                    Specialist note
                    <textarea
                      rows={2}
                      maxLength={1000}
                      autoFocus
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
                ) : state?.savedNote ? (
                  <p className="goal-note">
                    <strong>Note:</strong> {state.savedNote}
                  </p>
                ) : null}
                <div className="goal-foot">
                  <p className="hint" aria-live="polite">
                    {state?.saving
                      ? "Saving…"
                      : state?.error
                        ? ""
                        : state?.savedAt
                          ? `Last saved: ${state.savedAt}`
                          : "Not saved yet"}
                  </p>
                  <button
                    type="button"
                    className="button secondary"
                    aria-expanded={noteOpen}
                    aria-label={`${noteAction} for ${goal.title}`}
                    onClick={() => toggleNote(goal, noteOpen)}
                  >
                    {noteAction}
                  </button>
                </div>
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
