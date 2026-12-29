// The four steps of a child's record: Student Proforma (Intake), Profile & Therapy Settings, Monthly
// Therapy Plans and Progress Reports. Pure logic with no React imports, so the rules can be tested.
//
// Access follows the pages behind each tab. Therapists see no tabs. Administrators and the child's
// specialist see the first two; the plan page is specialist-only, so the plans tab is shown to
// specialists only. Progress Reports opens for specialists, and stays greyed out for administrators.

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
  /** Absent for a tab this role cannot open yet. */
  href?: string;
  current: boolean;
  /** Finished steps are shown in light blue with a tick, as in the mockups. */
  done: boolean;
};

function hrefFor(id: TabId, childId: string, role: Role): string | undefined {
  const base = `/children/${encodeURIComponent(childId)}`;
  switch (id) {
    case "proforma":
      return base;
    case "settings":
      return `${base}/settings`;
    case "plans":
      return `${base}/plans`;
    case "progress":
      return role === "SPECIALIST" ? `${base}/reports` : undefined;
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

// The steps that are finished for a child: the proforma once it is complete, and the settings once every
// enrolled service has a therapist.
export function completedSteps(child: {
  intakeStatus: "DRAFT" | "COMPLETE";
  therapies: readonly { therapists: readonly unknown[] }[];
}): TabId[] {
  const steps: TabId[] = [];
  if (child.intakeStatus === "COMPLETE") {
    steps.push("proforma");
  }
  if (child.therapies.length > 0 && child.therapies.every((enrolment) => enrolment.therapists.length > 0)) {
    steps.push("settings");
  }
  return steps;
}

export function workspaceTabs(
  role: Role,
  childId: string,
  current: TabId,
  completed: readonly TabId[] = [],
): WorkspaceTab[] {
  return visibleTabIds(role).map((id) => ({
    id,
    label: TAB_LABELS[id],
    href: hrefFor(id, childId, role),
    current: id === current,
    done: completed.includes(id),
  }));
}
