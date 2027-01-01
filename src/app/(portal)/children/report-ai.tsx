"use client";

import { useFormStatus } from "react-dom";

// The button that asks for an AI draft. The answer takes a while, so it says so and cannot be pressed twice.
export function AiSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button" type="submit" disabled={pending} aria-live="polite">
      {pending ? "Writing… this can take a minute" : label}
    </button>
  );
}

export function AiPrivacyNote() {
  return (
    <p className="hint">
      Sent to Anthropic: services, catalogue goals and results. Not sent: the child&apos;s name, age or admission number,
      family or staff names, your notes, and the wording of goals typed for this child.
    </p>
  );
}
