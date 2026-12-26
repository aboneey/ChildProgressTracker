import type { Metadata } from "next";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { requireUser } from "@/server/auth/guards";
import { PasswordForm } from "./password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Password" };

export default async function PasswordPage() {
  const user = await requireUser();

  return (
    <div className="offline">
      <div className="offline-card">
        <h1>Password</h1>
        <p className="lede">{user.email}</p>
        <PasswordForm requireCurrent={!user.mustChangePassword} />
        <SignOutButton tone="plain" />
      </div>
    </div>
  );
}
