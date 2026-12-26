import type { Metadata } from "next";
import { DialogButton } from "@/components/admin/dialog";
import { RowSubmit } from "@/components/admin/row-button";
import {
  ManageHeader,
  ManageStatus,
  ManageTable,
  type ManageRow,
} from "@/components/admin/manage-table";
import {
  createBranch,
  deleteBranch,
  renameBranch,
  setBranchActive,
} from "@/server/branches/actions";
import { listBranches } from "@/server/branches/query";
import { BRANCH_NAME_MAX, branchRowState, describeUsage } from "@/server/branches/rules";
import { requireRole } from "@/server/auth/guards";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const branches = await listBranches();

  const rows: ManageRow[] = branches.map((branch) => {
    const state = branchRowState(branch, branches, branch.childCount);

    return {
      id: branch.id,
      muted: !branch.active,
      cells: [
        <strong key="name">{branch.name}</strong>,
        <span key="status" className={branch.active ? "status-pill" : "status-pill is-off"}>
          {branch.active ? "Active" : "Deactivated"}
        </span>,
        <span key="use">{describeUsage(branch.childCount)}</span>,
      ],
      actions: (
        <>
          <DialogButton label="Edit" icon="edit" title={`Edit ${branch.name}`}>
            <form action={renameBranch} className="form">
              <input type="hidden" name="id" value={branch.id} />
              <label>
                Name
                <input
                  name="name"
                  required
                  maxLength={BRANCH_NAME_MAX}
                  defaultValue={branch.name}
                  autoComplete="off"
                />
              </label>
              <button className="button" type="submit">
                Save
              </button>
            </form>
          </DialogButton>

          <form action={setBranchActive}>
            <input type="hidden" name="id" value={branch.id} />
            <input type="hidden" name="active" value={branch.active ? "false" : "true"} />
            <RowSubmit icon="power" label={state.toggleLabel} disabled={!state.canToggle} reason={state.toggleReason} />
          </form>

          <DialogButton
            label="Delete" icon="trash"
            title={`Delete ${branch.name}?`}
            tone="danger"
            disabled={!state.canDelete}
            disabledReason={state.deleteReason}
          >
            <form action={deleteBranch} className="form">
              <input type="hidden" name="id" value={branch.id} />
              <p>
                Delete {branch.name}? This cannot be undone. A branch that children belong to can
                only be deactivated.
              </p>
              <button className="button secondary danger" type="submit">
                Delete {branch.name}
              </button>
            </form>
          </DialogButton>
        </>
      ),
    };
  });

  return (
    <div className="stack">
      <ManageHeader
        title="Branches"
        lede="The center locations offered when a child is enrolled. Greyed-out buttons are not available right now; hover over one to see why."
        action={
          <DialogButton label="Add new" title="Add a branch" tone="primary">
            <form action={createBranch} className="form">
              <label>
                Name
                <input name="name" required maxLength={BRANCH_NAME_MAX} autoComplete="off" />
              </label>
              <button className="button" type="submit">
                Add branch
              </button>
            </form>
          </DialogButton>
        }
      />
      <ManageStatus error={query.error} notice={query.notice} />

      <ManageTable
        caption="Branches"
        columns={[
          { key: "name", label: "Name", width: "26%" },
          { key: "status", label: "Status", width: "16%" },
          { key: "children", label: "Children", width: "14%" },
        ]}
        rows={rows}
        empty="No branches yet. Use Add new to create the first one."
      />
    </div>
  );
}
