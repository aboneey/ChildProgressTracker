import { requireRole } from "@/server/auth/guards";
import type { ReactNode } from "react";

export default async function ObservationsLayout({ children }: { children: ReactNode }) {
  await requireRole(["STAFF", "SPECIALIST"]);
  return children;
}
