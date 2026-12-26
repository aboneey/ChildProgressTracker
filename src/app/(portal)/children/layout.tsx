import { requireRole } from "@/server/auth/guards";
import type { ReactNode } from "react";

export default async function ChildrenLayout({ children }: { children: ReactNode }) {
  await requireRole(["ADMIN", "STAFF", "SPECIALIST"]);
  return children;
}
