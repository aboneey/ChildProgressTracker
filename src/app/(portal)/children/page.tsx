import type { Metadata } from "next";
import Link from "next/link";
import { ManageTable, type ManageRow } from "@/components/admin/manage-table";
import { PageSizeSync } from "@/components/directory/page-size-sync";

import { KpiCard } from "@/components/shell/kpi-card";
import { StatusPill } from "@/components/shell/status-pill";
import type { StatusVariant } from "@/components/shell/status";
import { getAppTimezone } from "@/lib/env";
import { requireUser } from "@/server/auth/guards";
import { canManageChildren } from "@/server/children/access";
import { ALL_BRANCHES, branchFilterValue } from "@/server/children/branch";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { branchFilterOptions } from "@/server/children/query";
import { loadDirectory, type DirectoryFilters } from "@/server/directory/query";
import { ALL_SERVICES, pageFrom, pageSizeFrom, serviceFilterValue, statusFilterFrom } from "@/server/directory/view";
import { therapyFilterOptions } from "@/server/therapies/query";
import { monthLabel, monthStartOf } from "@/server/plans/rules";
import type { DirectoryAction, DirectoryState } from "@/server/plans/states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Children Directory" };

const PLAN_LABEL: Record<DirectoryState, string> = {
  active: "Active",
  draft: "Draft (setup)",
  paused: "Paused",
  locked: "Locked",
  "rollover-due": "Rollover due",
  none: "No plan",
  inactive: "Not applicable",
};

const PLAN_VARIANT: Record<DirectoryState, StatusVariant> = {
  active: "active",
  draft: "draft",
  paused: "paused",
  locked: "inactive",
  "rollover-due": "rollover-due",
  none: "inactive",
  inactive: "inactive",
};

const ACTION_LABEL: Record<DirectoryAction, string> = {
  "view-profile": "View profile",
  "setup-plan": "Setup plan →",
  "open-plan": "Open plan →",
  review: "Review →",
};

export default async function ChildrenDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; branch?: string; service?: string; page?: string; size?: string }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const timeZone = getAppTimezone();
  const today = calendarDate(new Date(), timeZone);
  const currentMonth = monthStartOf(today);
  if (!currentMonth) {
    throw new Error("The current date could not be read for the directory.");
  }

  const [branches, therapies] = await Promise.all([branchFilterOptions(), therapyFilterOptions()]);
  const filters: DirectoryFilters = {
    q: (query.q ?? "").trim().slice(0, 80),
    status: statusFilterFrom(query.status),
    branch: branchFilterValue(query.branch, branches.map((branch) => branch.id)),
    service: serviceFilterValue(query.service, therapies.map((therapy) => therapy.id)),
  };
  const pageSize = pageSizeFrom(query.size);
  const data = await loadDirectory(user, { filters, page: pageFrom(query.page), pageSize, currentMonth });
  const searching =
    filters.q.length > 0 ||
    filters.status !== "active" ||
    filters.branch !== ALL_BRANCHES ||
    filters.service !== ALL_SERVICES;

  // Links keep the filters and the page size, so moving between pages does not reset them.
  const hrefFor = (page: number) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.status !== "active") params.set("status", filters.status);
    if (filters.branch !== ALL_BRANCHES) params.set("branch", filters.branch);
    if (filters.service !== ALL_SERVICES) params.set("service", filters.service);
    params.set("size", String(pageSize));
    params.set("page", String(page));
    return `/children?${params.toString()}`;
  };

  const first = data.total === 0 ? 0 : (data.page - 1) * pageSize + 1;
  const last = Math.min(data.page * pageSize, data.total);

  const rows: ManageRow[] = data.rows.map((row) => {
    const age = ageLabel(row.dateOfBirth, today);
    const href =
      row.action === "view-profile" ? `/children/${row.id}` : `/children/${row.id}/plans`;
    const buttonClass = row.action === "open-plan" || row.action === "setup-plan" ? "button" : "button secondary";
    return {
      id: row.id,
      muted: !row.active,
      cells: [
        <span key="adm">
          <strong>{row.code}</strong>
        </span>,
        <span key="student">
          <strong>{row.name}</strong>
          <br />
          <span className="hint">
            {age ? `${age} · ` : ""}Lead: {row.specialistName}
          </span>
        </span>,
        <StatusPill key="branch" variant="branch">
          {row.branchName}
        </StatusPill>,
        <span key="services" className="service-list">
          {row.services.length === 0 ? (
            <span className="hint">None yet</span>
          ) : (
            row.services.map((service) => (
              <span key={service.name} className="service-chip" title={service.name}>
                {service.chip}
              </span>
            ))
          )}
        </span>,
        <StatusPill key="status" variant={row.active ? "active" : "inactive"}>
          {row.active ? "Active" : "Inactive"}
        </StatusPill>,
        row.active ? (
          <StatusPill key="plan" variant={PLAN_VARIANT[row.state]}>
            {PLAN_LABEL[row.state]}
          </StatusPill>
        ) : (
          <span key="plan" className="hint">
            {PLAN_LABEL.inactive}
          </span>
        ),
      ],
      actions: (
        <Link className={buttonClass} href={href}>
          {ACTION_LABEL[row.action]}
        </Link>
      ),
    };
  });

  return (
    <div className="stack">
      {query.size === undefined ? <PageSizeSync /> : null}
      <div className="manage-head">
        <div>
          <h1>Admitted Children Roster</h1>
          <p className="lede">
            {user.role === "SPECIALIST"
              ? "Select a student to open their Monthly Therapy Plan, or register a new admission."
              : "Select a child to open their record, or register a new admission."}
          </p>
        </div>
        {canManageChildren(user.role) ? (
          <div className="manage-add">
            <Link className="button" href="/children/new">
              + New Student Admission
            </Link>
          </div>
        ) : null}
      </div>

      <div className="kpi-grid">
        <KpiCard label="Total active students" value={`${data.kpis.totalActive} Students`} tone="primary" />
        <KpiCard label={`Active monthly plans (${monthLabel(currentMonth)})`} value={`${data.kpis.activePlans} Active`} tone="success" />
        <KpiCard label="Pending initial plan setup" value={`${data.kpis.drafts} Drafts`} tone="warning" />
        <KpiCard label="Due for month-end rollover" value={`${data.kpis.rolloverDue} Due`} tone="danger" />
      </div>

      <form className="directory-filters" method="get">
        <label>
          Search
          <input name="q" defaultValue={filters.q} maxLength={80} placeholder="Name or admission no." />
        </label>
        <label>
          Branch
          <select name="branch" defaultValue={filters.branch}>
            <option value={ALL_BRANCHES}>All branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
                {branch.active ? "" : " · Deactivated"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={filters.status}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All</option>
          </select>
        </label>
        <label>
          Service
          <select name="service" defaultValue={filters.service}>
            <option value={ALL_SERVICES}>All services</option>
            {therapies.map((therapy) => (
              <option key={therapy.id} value={therapy.id}>
                {therapy.name}
                {therapy.active ? "" : " · Deactivated"}
              </option>
            ))}
          </select>
        </label>

        <input type="hidden" name="size" value={pageSize} />
        <button className="button secondary" type="submit">
          Apply
        </button>
        {searching ? (
          <Link className="back" href="/children">
            Reset filters
          </Link>
        ) : null}
      </form>

      <ManageTable
        caption="Admitted children"
        columns={[
          { key: "adm", label: "Adm no.", width: "12%" },
          { key: "student", label: "Student and age", width: "22%" },
          { key: "branch", label: "Center branch", width: "12%" },
          { key: "services", label: "Enrolled services", width: "24%" },
          { key: "status", label: "Status", width: "10%" },
          { key: "plan", label: "This month's plan", width: "14%" },
        ]}
        rows={rows}
        empty={
          searching
            ? "No children match these filters."
            : user.role === "ADMIN"
              ? "No children are enrolled yet."
              : "No children are assigned to you."
        }
      />

      {data.total > 0 ? (
        <nav className="pager" aria-label="Pages">
          <p>
            Showing {first}–{last} of {data.total} {data.total === 1 ? "student" : "students"}
          </p>
          <div className="pager-links">
            {data.page > 1 ? <Link href={hrefFor(data.page - 1)}>‹ Prev</Link> : <span aria-disabled="true">‹ Prev</span>}
            <span>
              Page {data.page} of {data.totalPages}
            </span>
            {data.page < data.totalPages ? (
              <Link href={hrefFor(data.page + 1)}>Next ›</Link>
            ) : (
              <span aria-disabled="true">Next ›</span>
            )}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
