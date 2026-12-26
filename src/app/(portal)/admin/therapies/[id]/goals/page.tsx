import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DialogButton } from "@/components/admin/dialog";
import { RowSubmit } from "@/components/admin/row-button";
import {
  ManageHeader,
  ManageStatus,
  ManageTable,
  type ManageRow,
} from "@/components/admin/manage-table";
import { requireRole } from "@/server/auth/guards";
import { createGoal, deleteGoal, setGoalActive, updateGoal } from "@/server/goals/actions";
import { listGoals, therapyForGoals } from "@/server/goals/query";
import { GOAL_TITLE_MAX, reviewGoalDelete, usageLabel } from "@/server/goals/rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Goals" };

function GoalField({ title = "" }: { title?: string }) {
  return (
    <label>
      Goal
      <input name="title" required maxLength={GOAL_TITLE_MAX} defaultValue={title} autoComplete="off" />
    </label>
  );
}

export default async function TherapyGoalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const { id } = await params;
  const query = await searchParams;

  const therapy = await therapyForGoals(id);
  if (!therapy) {
    notFound();
  }
  const goals = await listGoals(id);
  const addRefusal = therapy.takesGoals ? "" : `${therapy.name} does not take goals.`;

  const rows: ManageRow[] = goals.map((goal) => {
    const removal = reviewGoalDelete(goal.planSessionCount);
    return {
      id: goal.id,
      muted: !goal.active,
      cells: [
        <strong key="title">{goal.title}</strong>,
        <span key="status" className={goal.active ? "status-pill" : "status-pill is-off"}>
          {goal.active ? "Active" : "Inactive"}
        </span>,
        <span key="use">{usageLabel(goal.planSessionCount)}</span>,
      ],
      actions: (
        <>
          <DialogButton label="Edit" icon="edit" title={`Edit ${goal.title}`}>
            <form action={updateGoal} className="form">
              <input type="hidden" name="id" value={goal.id} />
              <GoalField title={goal.title} />
              <button className="button" type="submit">
                Save
              </button>
            </form>
          </DialogButton>

          <form action={setGoalActive}>
            <input type="hidden" name="id" value={goal.id} />
            <input type="hidden" name="active" value={goal.active ? "false" : "true"} />
            <RowSubmit icon="power" label={goal.active ? "Retire" : "Restore"} />
          </form>

          <DialogButton
            label="Delete" icon="trash"
            title={`Delete ${goal.title}?`}
            tone="danger"
            disabled={removal !== ""}
            disabledReason={removal}
          >
            <form action={deleteGoal} className="form">
              <input type="hidden" name="id" value={goal.id} />
              <p>Delete {goal.title}? This cannot be undone.</p>
              <button className="button secondary danger" type="submit">
                Delete {goal.title}
              </button>
            </form>
          </DialogButton>
        </>
      ),
    };
  });

  return (
    <div className="stack">
      <Link className="button secondary" href="/admin/therapies">
        Back to therapies
      </Link>
      <ManageHeader
        title={`Goals for ${therapy.name}`}
        lede={
          therapy.takesGoals
            ? "The goals a specialist can place in this therapy's sessions. A goal that a plan has used can be retired but not deleted, so the plan keeps its wording. Retired goals no longer appear for new plans."
            : `${therapy.name} does not take goals. Turn on "Takes monthly goals" for this therapy on the Therapies screen to add them.`
        }
        action={
          <DialogButton
            label="Add new"
            title={`Add a goal to ${therapy.name}`}
            tone="primary"
            disabled={addRefusal !== ""}
            disabledReason={addRefusal}
          >
            <form action={createGoal} className="form">
              <input type="hidden" name="therapyId" value={therapy.id} />
              <GoalField />
              <button className="button" type="submit">
                Add goal
              </button>
            </form>
          </DialogButton>
        }
      />
      <ManageStatus error={query.error} notice={query.notice} />

      <ManageTable
        caption={`Goals for ${therapy.name}`}
        columns={[
          { key: "title", label: "Goal", width: "50%" },
          { key: "status", label: "Status", width: "16%" },
          { key: "use", label: "Used in", width: "18%" },
        ]}
        rows={rows}
        empty="No goals yet. Use Add new to add the first one."
      />
    </div>
  );
}
