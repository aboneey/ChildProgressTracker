"use client";

import { type FormEvent, useState } from "react";
import { StatusPill } from "@/components/shell/status-pill";
import { GOAL_TITLE_MAX } from "@/server/goals/rules";
import { saveActiveGoals, savePlan } from "@/server/plans/actions";
import { reviewNewCustomGoal } from "@/server/plans/rules";

// The setup screen for a draft plan (Initial Monthly Plan mockup). One tab per enrolled service. Each tab has
// the service's goal catalogue as cards in two columns, and an added goal is marked on its own card. The fields keep
// the names the save action reads, so the rules for therapists and goals are the same as before.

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
};

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// One goal. "+ Add" only adds and "Remove" only removes; the card itself does nothing when clicked.
function GoalCard({
  title,
  added,
  custom = false,
  onAdd,
  onRemove,
}: {
  title: string;
  added: boolean;
  custom?: boolean;
  onAdd?: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={added ? "setup-goal is-added" : "setup-goal"}>
      <span className="setup-goal-title">
        {title} {custom ? <StatusPill variant="custom">Custom</StatusPill> : null}
      </span>
      {added ? <span className="setup-added">✓ Added</span> : null}
      {/* One button for both states, so keyboard focus stays on the card. The second click of a double-click on
          "+ Add" lands on "Remove", so it is ignored. */}
      <button
        type="button"
        className="button secondary"
        aria-label={`${added ? "Remove" : "Add"} ${title}`}
        onClick={(event) => {
          if (event.detail > 1) {
            return;
          }
          if (added) {
            onRemove();
          } else {
            onAdd?.();
          }
        }}
      >
        {added ? "Remove" : "+ Add"}
      </button>
    </li>
  );
}

// The custom goal being typed for one session. `open` is false once the box has been closed.
type CustomDraft = { open: boolean; text: string; error: string };

// "Add custom goal" opens a text box for one goal. Enter adds and Escape cancels; Enter must not save the whole plan.
function CustomGoalBox({
  sessionId,
  draft,
  onChange,
  onAdd,
}: {
  sessionId: string;
  /** Undefined until the box is first opened, so the button takes focus only after the box closes. */
  draft: CustomDraft | undefined;
  onChange: (draft: CustomDraft) => void;
  onAdd: () => void;
}) {
  if (!draft?.open) {
    return (
      <div>
        <button
          type="button"
          className="button secondary"
          autoFocus={draft !== undefined}
          onClick={() => onChange({ open: true, text: "", error: "" })}
        >
          Add custom goal
        </button>
      </div>
    );
  }
  const close = () => onChange({ open: false, text: "", error: "" });
  const errorId = `custom-error-${sessionId}`;
  return (
    <div className="setup-custom">
      <label>
        Custom goal
        <input
          type="text"
          autoFocus
          autoComplete="off"
          maxLength={GOAL_TITLE_MAX}
          value={draft.text}
          aria-invalid={draft.error !== ""}
          aria-describedby={draft.error ? errorId : undefined}
          onChange={(event) => onChange({ open: true, text: event.target.value, error: "" })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) {
              return;
            }
            if (event.key === "Enter") {
              event.preventDefault();
              onAdd();
            } else if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
        />
      </label>
      {draft.error ? (
        <p id={errorId} className="error" role="alert">
          {draft.error}
        </p>
      ) : null}
      <div className="row-actions">
        <button type="button" className="button" onClick={onAdd}>
          Add
        </button>
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
      </div>
    </div>
  );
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
  const [drafts, setDrafts] = useState<Record<string, CustomDraft>>({});
  const [query, setQuery] = useState("");
  const [therapists, setTherapists] = useState<Record<string, string>>(() =>
    Object.fromEntries(sessions.map((session) => [session.sessionId, session.therapistId])),
  );

  // Activation needs a therapist for every enrolled service (the same rule the server applies).
  const missing = sessions.filter((session) => !therapists[session.sessionId]);
  const noChoices = missing.filter((session) => session.choices.length === 0);

  const addGoal = (sessionId: string, goalId: string) =>
    setPicked((current) => {
      const chosen = current[sessionId] ?? [];
      return chosen.includes(goalId) ? current : { ...current, [sessionId]: [...chosen, goalId] };
    });

  const removeGoal = (sessionId: string, goalId: string) =>
    setPicked((current) => ({
      ...current,
      [sessionId]: (current[sessionId] ?? []).filter((id) => id !== goalId),
    }));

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

  const setDraft = (sessionId: string, draft: CustomDraft) =>
    setDrafts((current) => ({ ...current, [sessionId]: draft }));

  const addCustom = (sessionId: string) => {
    const text = drafts[sessionId]?.text ?? "";
    const existing = linesOf(typed[sessionId] ?? "");
    const { error, title } = reviewNewCustomGoal(text, existing);
    if (error) {
      setDraft(sessionId, { open: true, text, error });
      return;
    }
    setTyped((current) => ({ ...current, [sessionId]: [...existing, title].join("\n") }));
    setDraft(sessionId, { open: false, text: "", error: "" });
    // A search that would hide the new card is cleared, so the goal is seen to be added.
    if (!title.toLowerCase().includes(needle)) {
      setQuery("");
    }
  };

  // Text left in an open box is not a goal yet. Saving stops there, so the text is not lost silently.
  const stopIfUnfinished = (event: FormEvent) => {
    const index = sessions.findIndex((session) => drafts[session.sessionId]?.text.trim());
    if (index === -1) {
      return;
    }
    event.preventDefault();
    const { sessionId } = sessions[index];
    setActive(index);
    setDraft(sessionId, { ...drafts[sessionId], error: "Add or cancel this goal before saving." });
  };

  return (
    <form action={mode === "draft" ? savePlan : saveActiveGoals} onSubmit={stopIfUnfinished} className="plan-setup">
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
        const customGoals = linesOf(typed[session.sessionId] ?? "")
          .map((title, position) => ({ title, position }))
          .filter((goal) => goal.title.toLowerCase().includes(needle));
        const catalogue = session.catalogue.filter((goal) => goal.title.toLowerCase().includes(needle));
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

            {/* One posted field per added goal, apart from the cards, so a goal hidden by the search is still saved. */}
            {chosen.map((goalId) => (
              <input key={goalId} type="hidden" name={`goal_${session.sessionId}`} value={goalId} />
            ))}

            <div className="setup-panel">
              <h2 aria-live="polite">
                Master goal catalogue · {countFor(session.sessionId)} added
              </h2>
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
              ) : catalogue.length === 0 && customGoals.length === 0 ? (
                <p className="hint">No goals match this search.</p>
              ) : null}
              {catalogue.length > 0 || customGoals.length > 0 ? (
                <ul className="setup-list">
                  {catalogue.map((goal) => (
                    <GoalCard
                      key={goal.id}
                      title={goal.active ? goal.title : `${goal.title} · Retired`}
                      added={chosen.includes(goal.id)}
                      onAdd={() => addGoal(session.sessionId, goal.id)}
                      onRemove={() => removeGoal(session.sessionId, goal.id)}
                    />
                  ))}
                  {customGoals.map(({ title, position }) => (
                    <GoalCard
                      key={`custom-${position}`}
                      title={title}
                      custom
                      added
                      onRemove={() => removeCustom(session.sessionId, position)}
                    />
                  ))}
                </ul>
              ) : null}
              <input type="hidden" name={`custom_${session.sessionId}`} value={typed[session.sessionId] ?? ""} />
              <CustomGoalBox
                sessionId={session.sessionId}
                draft={drafts[session.sessionId]}
                onChange={(draft) => setDraft(session.sessionId, draft)}
                onAdd={() => addCustom(session.sessionId)}
              />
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
