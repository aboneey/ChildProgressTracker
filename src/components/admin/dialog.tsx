"use client";

import { useId, useRef, type ReactNode } from "react";
import { ActionIcon, type IconName } from "./icons";

// A button that opens a native modal <dialog>. The browser provides the focus trap,
// the Escape key and the backdrop; this component only wires the button to it.
//
// The forms inside post to server actions that redirect back to the page, so the page
// reloads and the dialog comes back closed. No open/closed state needs to be kept.

export function DialogButton({
  label,
  icon,
  title,
  tone = "secondary",
  disabled = false,
  disabledReason = "",
  children,
}: {
  /** Text on the button that opens the dialog. Shown beside the icon when one is given. */
  label: string;
  /** Icon for a row action. The label is then kept for screen readers and as the tooltip. */
  icon?: IconName;
  /** Heading inside the dialog. */
  title: string;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  /** Shown on hover when the button is disabled. */
  disabledReason?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const buttonClass =
    tone === "primary" ? "button" : tone === "danger" ? "button secondary danger" : "button secondary";

  return (
    <>
      <button
        type="button"
        className={buttonClass}
        disabled={disabled}
        title={disabled && disabledReason ? disabledReason : icon ? label : undefined}
        onClick={() => ref.current?.showModal()}
        aria-haspopup="dialog"
      >
        {icon ? (
          <>
            <ActionIcon name={icon} />
            <span className="action-label">{label}</span>
          </>
        ) : (
          label
        )}
      </button>
      <dialog
        ref={ref}
        className="dialog"
        aria-labelledby={titleId}
        onClick={(event) => {
          // A click on the backdrop lands on the <dialog> element itself, not on its content.
          if (event.target === ref.current) {
            ref.current?.close();
          }
        }}
      >
        <div className="dialog-body">
          <h2 id={titleId}>{title}</h2>
          {children}
          <button
            type="button"
            className="button secondary"
            onClick={() => ref.current?.close()}
          >
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
