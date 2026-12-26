import type { Metadata } from "next";
import { DialogButton } from "@/components/admin/dialog";
import { RowSubmit } from "@/components/admin/row-button";
import {
  ManageHeader,
  ManageStatus,
  ManageTable,
  type ManageRow,
} from "@/components/admin/manage-table";
import { requireRole } from "@/server/auth/guards";
import { CODE_MAX, NAME_MAX, catalogueRowState, describeUsage } from "@/server/catalogues/rules";
import {
  createDiagnosis,
  deleteDiagnosis,
  setDiagnosisActive,
  updateDiagnosis,
} from "@/server/diagnoses/actions";
import { listDiagnoses } from "@/server/diagnoses/query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Diagnoses" };

function DiagnosisFields({ name = "", code = "" }: { name?: string; code?: string }) {
  return (
    <>
      <label>
        Name
        <input name="name" required maxLength={NAME_MAX} defaultValue={name} autoComplete="off" />
      </label>
      <label>
        Short form <span className="hint">(optional, for example ASD)</span>
        <input name="code" maxLength={CODE_MAX} defaultValue={code} autoComplete="off" />
      </label>
    </>
  );
}

export default async function DiagnosesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const diagnoses = await listDiagnoses();

  const rows: ManageRow[] = diagnoses.map((diagnosis) => {
    const state = catalogueRowState({
      isOther: diagnosis.isOther,
      active: diagnosis.active,
      inUse: diagnosis.childCount,
      noun: "diagnosis",
    });

    return {
      id: diagnosis.id,
      muted: !diagnosis.active,
      cells: [
        <span key="name">
          <strong>{diagnosis.name}</strong>
          {diagnosis.code ? <span className="code-tag"> {diagnosis.code}</span> : null}
        </span>,
        <span key="status" className={diagnosis.active ? "status-pill" : "status-pill is-off"}>
          {diagnosis.active ? "Active" : "Deactivated"}
        </span>,
        <span key="use">{describeUsage(diagnosis.childCount)}</span>,
      ],
      actions: (
        <>
          <DialogButton
            label="Edit" icon="edit"
            title={`Edit ${diagnosis.name}`}
            disabled={!state.canEdit}
            disabledReason={state.editReason}
          >
            <form action={updateDiagnosis} className="form">
              <input type="hidden" name="id" value={diagnosis.id} />
              <DiagnosisFields name={diagnosis.name} code={diagnosis.code ?? ""} />
              <button className="button" type="submit">
                Save
              </button>
            </form>
          </DialogButton>

          <form action={setDiagnosisActive}>
            <input type="hidden" name="id" value={diagnosis.id} />
            <input type="hidden" name="active" value={diagnosis.active ? "false" : "true"} />
            <RowSubmit icon="power" label={state.toggleLabel} disabled={!state.canToggle} reason={state.toggleReason} />
          </form>

          <DialogButton
            label="Delete" icon="trash"
            title={`Delete ${diagnosis.name}?`}
            tone="danger"
            disabled={!state.canDelete}
            disabledReason={state.deleteReason}
          >
            <form action={deleteDiagnosis} className="form">
              <input type="hidden" name="id" value={diagnosis.id} />
              <p>
                Delete {diagnosis.name}? This cannot be undone. A diagnosis that children have
                can only be deactivated.
              </p>
              <button className="button secondary danger" type="submit">
                Delete {diagnosis.name}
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
        title="Diagnoses"
        lede="The medical diagnoses offered when a child is enrolled. Greyed-out buttons are not available right now; hover over one to see why."
        action={
          <DialogButton label="Add new" title="Add a diagnosis" tone="primary">
            <form action={createDiagnosis} className="form">
              <DiagnosisFields />
              <button className="button" type="submit">
                Add diagnosis
              </button>
            </form>
          </DialogButton>
        }
      />
      <ManageStatus error={query.error} notice={query.notice} />

      <ManageTable
        caption="Diagnoses"
        columns={[
          { key: "name", label: "Name", width: "38%" },
          { key: "status", label: "Status", width: "13%" },
          { key: "children", label: "Children", width: "12%" },
        ]}
        rows={rows}
        empty="No diagnoses yet. Use Add new to create the first one."
      />
    </div>
  );
}
