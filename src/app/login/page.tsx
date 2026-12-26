import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.mustChangePassword ? "/account/password" : "/");
  }

  return (
    <div className="offline">
      <div className="offline-card">
        <h1>Sign in</h1>
        <p className="lede">Child Progress Tracker for the center.</p>
        <LoginForm />
      </div>
    </div>
  );
}
