"use client";

import { useState } from "react";
import { StatusPill } from "@/components/shell/status-pill";
import { saveActiveGoals, savePlan } from "@/server/plans/actions";

// The setup screen for a draft plan (Initial Monthly Plan mockup). One tab per enrolled service. Each tab has
// the service's goal catalogue on the left, and the goals chosen for the month on the right. The fields keep the
// names the save action reads, so the rules for therapists and goals are the same as before.

export type SetupChoice = { userId: string; name: string; active: boolean };
export type SetupGoal = { id: string; title: string; active: boolean };
export type SetupSession = {
  sessionId: string;
  serviceName: string;
  therapistId: string;
  choices: SetupChoice[];
  catalogue: SetupGoal[];
  placedGoalIds: string[];
  typedGoals: string[];
  /** Where the goals already in the plan start, by catalogue goal id or by typed title. */
  baselines: Record<string, number>;
};

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function PlanSetupForm({
  planId,
  heading,
  sessions,
  mode = "draft",
}: {
  planId: string;
  /** The plan's month, for example "January 2027". */
  heading: string;
  sessions: SetupSession[];
  /** A draft is saved in full. An active plan only has its goals added or removed; progress is kept. */
  mode?: "draft" | "active";
}) {
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(sessions.map((session) => [session.sessionId, session.placedGoalIds])),
  );
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(sessions.map((session) => [session.sessionId, session.typedGoals.join("\n")])),
  );
  const [query, setQuery] = useState("");
  const [therapists, setTherapists] = useState<Record<string, string>>(() =>
    Object.fromEntries(sessions.map((session) => [session.sessionId, session.therapistId])),
  );

  // Activation needs a therapist for every enrolled service (the same rule the server applies).
  const missing = sessions.filter((session) => !therapists[session.sessionId]);
  const noChoices = missing.filter((session) => session.choices.length === 0);

  const toggle = (sessionId: string, goalId: string) =>
    setPicked((current) => {
      const chosen = current[sessionId] ?? [];
      return {
        ...current,
        [sessionId]: chosen.includes(goalId) ? chosen.filter((id) => id !== goalId) : [...chosen, goalId],
      };
    });

  const removeCustom = (sessionId: string, index: number) =>
    setTyped((current) => ({
      ...current,
      [sessionId]: linesOf(current[sessionId] ?? "")
        .filter((_, position) => position !== index)
        .join("\n"),
    }));

  const countFor = (sessionId: string) => (picked[sessionId]?.length ?? 0) + linesOf(typed[sessionId] ?? "").length;
  const totalGoals = sessions.reduce((sum, session) => sum + countFor(session.sessionId), 0);
  const needle = query.trim().toLowerCase();

  return (
    <form action={mode === "draft" ? savePlan : saveActiveGoals} className="plan-setup">
      <input type="hidden" name="planId" value={planId} />

      {missing.length > 0 ? (
        <div className="error" role="status">
          <p>
            <strong>Activation needs a therapist for every enrolled service.</strong> Not set:{" "}
            {missing.map((session) => session.serviceName).join(", ")}. Choose a therapist for each one, save the draft,
            then activate.
          </p>
          {noChoices.length > 0 ? (
            <p>
              No therapist works with the child on {noChoices.map((session) => session.serviceName).join(", ")} yet.
              Choose one in Settings first.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="notice" role="status">
          Every enrolled service has a therapist. Save the draft, then activate.
        </p>
      )}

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
            {session.serviceName} ({countFor(session.sessionId)})
          </button>
        ))}
      </div>

      {sessions.map((session, index) => {
        const chosen = picked[session.sessionId] ?? [];
        const customLines = linesOf(typed[session.sessionId] ?? "");
        const catalogue = session.catalogue.filter((goal) => goal.title.toLowerCase().includes(needle));
        const selectedGoals = session.catalogue.filter((goal) => chosen.includes(goal.id));
        return (
          <section key={session.sessionId} role="tabpanel" hidden={index !== active} className="setup-pane">
            <input type="hidden" name="sessionId" value={session.sessionId} />
            <label>
              Assigned therapist
              <select
                name={`therapist_${session.sessionId}`}
                value={therapists[session.sessionId] ?? ""}
                onChange={(event) =>
                  setTherapists((current) => ({ ...current, [session.sessionId]: event.target.value }))
                }
              >
                <option value="">Not chosen yet</option>
                {session.choices.map((choice) => (
                  <option key={choice.userId} value={choice.userId}>
                    {choice.name}
                    {choice.active ? "" : " · Deactivated"}
                  </option>
                ))}
              </select>
            </label>
            {session.choices.length === 0 ? (
              <p className="hint">No therapist works with the child on {session.serviceName} yet. Choose one in Settings.</p>
            ) : null}

            <div className="setup-columns">
              <div className="setup-panel">
                <h2>Master goal catalogue</h2>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={`Search ${session.serviceName} goals`}
                  aria-label={`Search ${session.serviceName} goals`}
                />
                {session.catalogue.length === 0 ? (
                  <p className="hint">
                    No goals for {session.serviceName} yet. An administrator adds them on the Therapies screen. You can
                    create a goal below in the meantime.
                  </p>
                ) : catalogue.length === 0 ? (
                  <p className="hint">No goals match this search.</p>
                ) : (
                  <ul className="setup-list">
                    {catalogue.map((goal) => {
                      const added = chosen.includes(goal.id);
                      return (
                        <li key={goal.id}>
                          <label className={added ? "setup-goal is-added" : "setup-goal"}>
                            <input
                              type="checkbox"
                              name={`goal_${session.sessionId}`}
                              value={goal.id}
                              checked={added}
                              onChange={() => toggle(session.sessionId, goal.id)}
                            />
                            <span>
                              {goal.title}
                              {goal.active ? "" : " · Retired"}
                            </span>
                            <span className="setup-add">{added ? "✓ Added" : "+ Add"}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <label>
                  Create custom goal <span className="hint">(one per line)</span>
                  <textarea
                    name={`custom_${session.sessionId}`}
                    rows={3}
                    value={typed[session.sessionId] ?? ""}
                    onChange={(event) =>
                      setTyped((current) => ({ ...current, [session.sessionId]: event.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="setup-panel">
                <h2>
                  Selected goals for {heading} ({countFor(session.sessionId)})
                </h2>
                {selectedGoals.length === 0 && customLines.length === 0 ? (
                  <p className="hint">No goals chosen yet. Add goals from the catalogue.</p>
                ) : (
                  <ul className="setup-list">
                    {selectedGoals.map((goal) => (
                      <li key={goal.id} className="setup-selected">
                        <span>
                          {goal.title} <StatusPill variant="catalog">Catalog</StatusPill>
                        </span>
                        <span className="hint">Baseline {session.baselines[goal.id] ?? 0}% · 10% steps</span>
                        <button type="button" className="button secondary" onClick={() => toggle(session.sessionId, goal.id)}>
                          Remove
                        </button>
                      </li>
                    ))}
                    {customLines.map((title, position) => (
                      <li key={`custom-${position}`} className="setup-selected">
                        <span>
                          {title} <StatusPill variant="custom">Custom</StatusPill>
                        </span>
                        <span className="hint">Baseline {session.baselines[title] ?? 0}% · 10% steps</span>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => removeCustom(session.sessionId, position)}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>


          </section>
        );
      })}

      <div className="intake-footer">
        <p className="intake-summary" aria-live="polite">
          {heading} • {sessions.length} {sessions.length === 1 ? "service" : "services"} • {totalGoals}{" "}
          {totalGoals === 1 ? "goal" : "goals"}
        </p>
        <div className="row-actions">
          <button className="button secondary" type="submit">
            {mode === "draft" ? "Save Draft" : "Save goal changes"}
          </button>
        </div>
      </div>
    </form>
  );
}
