import { requireRole } from "@/server/auth/guards";
import type { ReactNode } from "react";

export default async function ReportsLayout({ children }: { children: ReactNode }) {
  await requireRole(["SPECIALIST"]);
  return children;
}
