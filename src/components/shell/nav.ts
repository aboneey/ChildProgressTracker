// The navigation for each role. Pure data, with no React imports, so the rules can be tested.
// The brand name links to the home page, so "Dashboard" is no longer a menu item.

import type { Role } from "@/server/auth/roles";

export type NavItem = {
  href: string;
  label: string;
  /** Shown greyed out until the screen is built. */
  later?: boolean;
};

export const NAV_BY_ROLE: Record<Role, readonly NavItem[]> = {
  ADMIN: [
    { href: "/children", label: "Children Directory" },
    { href: "/reports", label: "Monthly Reports", later: true },
    { href: "/admin/branches", label: "Branches" },
    { href: "/admin/diagnoses", label: "Diagnoses" },
    { href: "/admin/therapies", label: "Therapies" },
    { href: "/admin/users", label: "Users" },
  ],
  STAFF: [
    { href: "/children", label: "My children" },
    { href: "/observations", label: "Observations" },
  ],
  SPECIALIST: [
    { href: "/children", label: "Children Directory" },
    { href: "/reports", label: "Monthly Reports", later: true },
  ],
};
