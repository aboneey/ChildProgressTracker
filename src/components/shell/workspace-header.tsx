import Link from "next/link";
import type { Role } from "@/server/auth/roles";
import { StatusPill } from "./status-pill";
import { workspaceTabs, type TabId } from "./workspace";

// The header and step tabs shown on a child's pages. Tabs a role cannot use are not shown at all, and
// the tab that matches the page is marked as the current page for screen readers.
export function ChildWorkspaceHeader({
  role,
  childId,
  name,
  admissionNo,
  age,
  branch,
  active,
  current,
  completed,
}: {
  role: Role;
  childId: string;
  name: string;
  admissionNo: string;
  age: string;
  branch: string;
  active: boolean;
  current: TabId;
  /** Finished steps (completedSteps). */
  completed: readonly TabId[];
}) {
  const tabs = workspaceTabs(role, childId, current, completed);

  return (
    <div className="workspace">
      <Link className="back" href="/children">
        ← Children Directory
      </Link>
      <header className="workspace-header">
        <div>
          <h1>{name}</h1>
          <p className="workspace-meta">
            Adm no. {admissionNo}
            {age ? ` · Age ${age}` : ""}
          </p>
        </div>
        <div className="workspace-badges">
          <StatusPill variant="branch">Branch: {branch}</StatusPill>
          <StatusPill variant={active ? "active" : "inactive"}>Status: {active ? "Active" : "Inactive"}</StatusPill>
        </div>
      </header>
      {tabs.length > 0 ? (
        <nav className="workspace-tabs" aria-label="Child record">
          {tabs.map((tab) =>
            tab.href ? (
              <Link
                key={tab.id}
                href={tab.href}
                className={
                  tab.current ? "step-tab step-tab--active" : tab.done ? "step-tab step-tab--completed" : "step-tab"
                }
                aria-current={tab.current ? "page" : undefined}
              >
                {tab.done ? (
                  <>
                    <span aria-hidden="true">✓&nbsp;</span>
                    <span className="sr-only">Completed: </span>
                  </>
                ) : null}
                {tab.label}
              </Link>
            ) : (
              <span key={tab.id} className="step-tab is-later" aria-disabled="true" title="Available later">
                {tab.label}
              </span>
            ),
          )}
        </nav>
      ) : null}
    </div>
  );
}
