// The four steps of a child's record: Student Proforma (Intake), Profile & Therapy Settings, Monthly
// Therapy Plans and Progress Reports. Pure logic with no React imports, so the rules can be tested.
//
// Access follows the pages behind each tab. Therapists see no tabs. Administrators and the child's
// specialist see the first two; the plan page is specialist-only, so the plans tab is shown to
// specialists only. Progress Reports is listed but greyed out until it is built.

import type { Role } from "@/server/auth/roles";

export const TAB_IDS = ["proforma", "settings", "plans", "progress"] as const;
export type TabId = (typeof TAB_IDS)[number];

export const TAB_LABELS: Record<TabId, string> = {
  proforma: "1. Student Proforma (Intake)",
  settings: "2. Profile & Therapy Settings",
  plans: "3. Monthly Therapy Plans",
  progress: "4. Progress Reports",
};

export type WorkspaceTab = {
  id: TabId;
  label: string;
  /** Absent for a tab that is not built yet. */
  href?: string;
  current: boolean;
};

function hrefFor(id: TabId, childId: string): string | undefined {
  const base = `/children/${encodeURIComponent(childId)}`;
  switch (id) {
    case "proforma":
      return base;
    case "settings":
      return `${base}/settings`;
    case "plans":
      return `${base}/plans`;
    case "progress":
      return undefined;
  }
}

export function visibleTabIds(role: Role): readonly TabId[] {
  if (role === "STAFF") {
    return [];
  }
  if (role === "SPECIALIST") {
    return TAB_IDS;
  }
  return TAB_IDS.filter((id) => id !== "plans");
}

export function workspaceTabs(role: Role, childId: string, current: TabId): WorkspaceTab[] {
  return visibleTabIds(role).map((id) => ({
    id,
    label: TAB_LABELS[id],
    href: hrefFor(id, childId),
    current: id === current,
  }));
}
