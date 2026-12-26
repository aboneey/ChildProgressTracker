"use client";

import { useActionState } from "react";
import { changePassword, type FormState } from "@/server/auth/actions";

const initial: FormState = { error: "" };

export function PasswordForm({ requireCurrent }: { requireCurrent: boolean }) {
  const [state, action, pending] = useActionState(changePassword, initial);

  return (
    <form action={action} className="form">
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      {requireCurrent ? (
        <label>
          Current password
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
      ) : (
        <p className="lede">Choose a new password before continuing.</p>
      )}
      <label>
        New password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={200}
        />
      </label>
      <label>
        Confirm password
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={200}
        />
      </label>
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
