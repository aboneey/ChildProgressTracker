// Temporary password fields used by the account and therapist forms. The person is asked
// to choose their own password at the next sign-in.
export function PasswordFields() {
  return (
    <>
      <label>
        Temporary password
        <input
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={200}
          autoComplete="new-password"
        />
      </label>
      <label>
        Confirm password
        <input
          name="confirm"
          type="password"
          required
          minLength={10}
          maxLength={200}
          autoComplete="new-password"
        />
      </label>
      <p className="hint">The person must choose their own password at the next sign-in.</p>
    </>
  );
}
