"use client";

import { signOut } from "@/server/auth/actions";

export function SignOutButton({ tone = "header" }: { tone?: "header" | "plain" }) {
  return (
    <form action={signOut}>
      <button className={tone === "plain" ? "button secondary" : "sign-out"} type="submit">
        Sign out
      </button>
    </form>
  );
}
