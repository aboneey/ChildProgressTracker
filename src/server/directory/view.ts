// Rules for the children directory: paging, the month arithmetic it needs, and the action each viewer
// gets on a row. No database or framework imports, so every rule can be tested on its own.

import type { Role } from "@/server/auth/roles";
import { directoryAction, type DirectoryAction, type DirectoryState } from "@/server/plans/states";

// Decision D14: 10 rows on desktop, 5 on phones. The page asks for 5 on phones, using its size parameter.
export const DESKTOP_PAGE_SIZE = 10;
export const PHONE_PAGE_SIZE = 5;

export function pageSizeFrom(raw: string | undefined): number {
  return raw === String(PHONE_PAGE_SIZE) ? PHONE_PAGE_SIZE : DESKTOP_PAGE_SIZE;
}

export function pageFrom(raw: string | undefined): number {
  const value = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(value) && value >= 1 ? value : 1;
}

export function totalPagesFor(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(1, page), totalPages);
}

// Shifts a first-of-month date ("2026-12-01") by whole months, across year ends.
export function shiftMonth(monthStart: string, months: number): string {
  const [year, month] = monthStart.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const shiftedYear = Math.floor(index / 12);
  const shiftedMonth = (index % 12) + 1;
  return `${shiftedYear}-${String(shiftedMonth).padStart(2, "0")}-01`;
}

// Only specialists have plan pages (see the plan page's access check), so other roles get "View profile".
export function actionForViewer(role: Role, state: DirectoryState): DirectoryAction {
  if (role !== "SPECIALIST") {
    return "view-profile";
  }
  return directoryAction(state);
}

export const ALL_SERVICES = "ALL";

// The service filter on the children list. Anything that is not a known therapy id means "all services",
// so a stale or edited link shows every child rather than an empty list.
export function serviceFilterValue(raw: string | undefined, knownIds: readonly string[]): string {
  const value = (raw ?? "").trim();
  return knownIds.includes(value) ? value : ALL_SERVICES;
}

export const STATUS_FILTERS = ["active", "inactive", "all"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export function statusFilterFrom(raw: string | undefined): StatusFilter {
  return raw === "inactive" || raw === "all" ? raw : "active";
}
