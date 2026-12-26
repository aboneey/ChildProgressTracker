import type { Metadata } from "next";
import { DialogButton } from "@/components/admin/dialog";
import { RowSubmit } from "@/components/admin/row-button";
import { PasswordFields } from "@/components/admin/password-fields";
import {
  ManageHeader,
  ManageStatus,
  ManageTable,
  type ManageRow,
} from "@/components/admin/manage-table";
import {
  createAccount,
  setAccountActive,
  setAccountRole,
  setTemporaryPassword,
} from "@/server/auth/actions";
import { accountRowState } from "@/server/auth/account-rules";
import { requireRole } from "@/server/auth/guards";
import { ROLE_LABEL, ROLES } from "@/server/auth/roles";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Users" };


type BranchChoice = { id: string; name: string; active: boolean };

// A therapist works in one branch. Other roles work across branches and have none.
function BranchSelect({ branches, defaultValue }: { branches: BranchChoice[]; defaultValue: string }) {
  return (
    <label>
      Branch <span className="hint">(therapists only; choose one)</span>
      <select name="branchId" defaultValue={defaultValue}>
        <option value="">No branch</option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
            {branch.active ? "" : " · Deactivated"}
          </option>
        ))}
      </select>
    </label>
  );
}

function RoleSelect({ defaultValue }: { defaultValue: string }) {
  return (
    <label>
      Role
      <select name="role" defaultValue={defaultValue}>
        {ROLES.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABEL[role]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const actor = await requireRole(["ADMIN"]);
  const query = await searchParams;
  const accounts = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      branchId: true,
      branch: { select: { name: true } },
    },
  });
  const branches = await prisma.branch.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, active: true },
  });
  const branchChoices = branches.filter((branch) => branch.active);

  const rows: ManageRow[] = accounts.map((account) => {
    const state = accountRowState(account, accounts, actor.id);

    return {
      id: account.id,
      muted: !account.active,
      cells: [
        <span key="name" className="account-name">
          <strong>{account.name}</strong>
          <span className="truncate muted" title={account.email}>
            {account.email}
          </span>
        </span>,
        <span key="role">{ROLE_LABEL[account.role]}</span>,
        <span key="branch">{account.role === "STAFF" ? (account.branch?.name ?? "Not set") : "All branches"}</span>,
        <span key="status" className={account.active ? "status-pill" : "status-pill is-off"}>
          {account.active ? "Active" : "Deactivated"}
        </span>,
      ],
      actions: (
        <>
          <DialogButton
            label="Edit" icon="edit"
            title={`Edit ${account.name}`}
            disabled={!state.canEdit}
            disabledReason={state.editReason}
          >
            <form action={setAccountRole} className="form">
              <input type="hidden" name="userId" value={account.id} />
              <RoleSelect defaultValue={account.role} />
              <BranchSelect
                branches={branches.filter((branch) => branch.active || branch.id === account.branchId)}
                defaultValue={account.branchId ?? ""}
              />
              <button className="button" type="submit">
                Save role
              </button>
            </form>
          </DialogButton>

          <form action={setAccountActive}>
            <input type="hidden" name="userId" value={account.id} />
            <input type="hidden" name="active" value={account.active ? "false" : "true"} />
            <RowSubmit icon="power" label={state.toggleLabel} disabled={!state.canToggle} reason={state.toggleReason} />
          </form>

          <DialogButton
            label="Password" icon="key"
            title={`Set a password for ${account.name}`}
            disabled={!state.canResetPassword}
            disabledReason={state.resetReason}
          >
            <form action={setTemporaryPassword} className="form">
              <input type="hidden" name="userId" value={account.id} />
              <PasswordFields />
              <button className="button" type="submit">
                Save password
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
        title="Users"
        lede="Who can sign in to the center portal and with which role. To add a therapist, create a Therapist account here, then choose their therapies on the Therapies screen. A person who leaves is deactivated, not deleted, so their past work stays attributable."
        action={
          <DialogButton label="Add new" title="Add an account" tone="primary">
            <form action={createAccount} className="form">
              <label>
                Name
                <input name="name" required maxLength={80} autoComplete="name" />
              </label>
              <label>
                Email
                <input name="email" type="email" required autoComplete="off" />
              </label>
              <RoleSelect defaultValue="STAFF" />
              <BranchSelect branches={branchChoices} defaultValue="" />
              <PasswordFields />
              <button className="button" type="submit">
                Create account
              </button>
            </form>
          </DialogButton>
        }
      />
      <ManageStatus error={query.error} notice={query.notice} />

      <ManageTable
        caption="Users"
        columns={[
          { key: "name", label: "Name and email", width: "36%" },
          { key: "role", label: "Role", width: "12%" },
          { key: "branch", label: "Branch", width: "14%" },
          { key: "status", label: "Status", width: "12%" },
        ]}
        rows={rows}
        empty="No accounts yet. Use Add new to create the first one."
      />
    </div>
  );
}
