"use client";

import { useState, type ReactNode } from "react";

// The footer band of an active plan, as on the other screens: a summary on the left and the actions on the right.
// "+ Add / Remove Goals" opens the goal editor above the footer. The editor is only shown while it is open.
export function PlanGoalsPanel({
  summary,
  footerActions,
  editor,
}: {
  summary: string;
  /** Actions shown in the footer, such as Pause plan. */
  footerActions: ReactNode;
  /** The goal editor. Shown above the footer while it is open. */
  editor: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? (
        <section id="manage-goals" className="panel stack" aria-label="Add or remove goals">
          <h2>Add / Remove Goals</h2>
          <p className="hint">Goals can be added or removed until the month is locked. A goal that stays keeps its progress.</p>
          {editor}
        </section>
      ) : null}
      <footer className="intake-footer">
        <p className="intake-summary">{summary}</p>
        <div className="row-actions">
          {footerActions}
          <button
            type="button"
            className="button secondary button--goals"
            aria-expanded={open}
            aria-controls="manage-goals"
            onClick={() => setOpen((current) => !current)}
          >
            {open ? "Close goal editor" : "+ Add / Remove Goals"}
          </button>
        </div>
      </footer>
    </>
  );
}
