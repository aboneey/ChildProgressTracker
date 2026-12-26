import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/server/auth/guards";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (user.mustChangePassword) {
    redirect("/account/password");
  }

  return (
    <AppShell role={user.role} name={user.name}>
      {children}
    </AppShell>
  );
}
