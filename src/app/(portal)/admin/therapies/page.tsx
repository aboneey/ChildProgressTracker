import type { Metadata } from "next";
import Link from "next/link";
import { ActionIcon } from "@/components/admin/icons";
import { DialogButton } from "@/components/admin/dialog";
import { RowSubmit } from "@/components/admin/row-button";
import {
  ManageHeader,
  ManageStatus,
  ManageTable,
  type ManageRow,
} from "@/components/admin/manage-table";
import { requireRole } from "@/server/auth/guards";
import { CODE_MAX, NAME_MAX, catalogueRowState } from "@/server/catalogues/rules";
import {
  createTherapy,
  deleteTherapy,
  setTherapyActive,
  updateTherapy,
} from "@/server/therapies/actions";
import { listTherapies, listTherapists } from "@/server/therapies/query";
import { THERAPY_TYPES, therapyTypeLabel } from "@/server/therapies/rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Therapies" };

function TherapyFields({
  name = "",
  code = "",
  shortName = "",
  kind = "THERAPY",
  takesGoals = true,
  therapists,
  qualifiedIds = [],
}: {
  name?: string;
  code?: string;
  shortName?: string;
  kind?: string;
  takesGoals?: boolean;
  therapists: { id: string; name: string; active: boolean }[];
  qualifiedIds?: string[];
}) {
  return (
    <>
      <label>
        Name
        <input name="name" required maxLength={NAME_MAX} defaultValue={name} autoComplete="off" />
      </label>
      <label>
        Short form <span className="hint">(optional, for example PT)</span>
        <input name="code" maxLength={CODE_MAX} defaultValue={code} autoComplete="off" />
      </label>
      <label>
        Chip label <span className="hint">(optional, for example OT; the full name is used when blank)</span>
        <input name="shortName" maxLength={CODE_MAX} defaultValue={shortName} autoComplete="off" />
      </label>
      <label>
        Type
        <select name="kind" defaultValue={kind}>
          {THERAPY_TYPES.map((type) => (
            <option key={type} value={type}>
              {therapyTypeLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" name="takesGoals" defaultChecked={takesGoals} />
        <span>Takes monthly goals and sessions</span>
      </label>
      <fieldset className="checks">
        <legend>Therapists qualified for this therapy</legend>
        {therapists.length === 0 ? (
          <p className="hint">Add therapist accounts on the Users screen first.</p>
        ) : (
          therapists.map((person) => {
            const qualified = qualifiedIds.includes(person.id);
            return (
              <label key={person.id}>
                <input
                  type="checkbox"
                  name="therapist"
                  value={person.id}
                  defaultChecked={qualified}
                  disabled={!person.active && !qualified}
                />
                <span>
                  {person.name}
                  {person.active ? "" : " · Deactivated"}
                </span>
              </label>
            );
          })
        )}
      </fieldset>
    </>
  );
}

export default async function TherapiesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const [therapies, therapists] = await Promise.all([listTherapies(), listTherapists()]);

  const rows: ManageRow[] = therapies.map((therapy) => {
    const state = catalogueRowState({
      isOther: therapy.isOther,
      active: therapy.active,
      inUse: therapy.childCount,
      noun: "therapy",
    });

    return {
      id: therapy.id,
      muted: !therapy.active,
      cells: [
        <span key="name">
          <strong>{therapy.name}</strong>
          {therapy.code ? <span className="code-tag"> {therapy.code}</span> : null}
        </span>,
        <span key="type">{therapyTypeLabel(therapy.kind)}</span>,
        <span key="goals">{therapy.takesGoals ? "Yes" : "No"}</span>,
        <span key="status" className={therapy.active ? "status-pill" : "status-pill is-off"}>
          {therapy.active ? "Active" : "Deactivated"}
        </span>,
      ],
      actions: (
        <>
          {therapy.takesGoals ? (
            <Link
              className="button secondary"
              href={`/admin/therapies/${therapy.id}/goals`}
              title="Goals"
            >
              <ActionIcon name="list" />
              <span className="action-label">Goals</span>
            </Link>
          ) : (
            <span
              className="button secondary"
              aria-disabled="true"
              title="This therapy does not take goals."
            >
              <ActionIcon name="list" />
              <span className="action-label">Goals</span>
            </span>
          )}
          <DialogButton
            label="Edit" icon="edit"
            title={`Edit ${therapy.name}`}
            disabled={!state.canEdit}
            disabledReason={state.editReason}
          >
            <form action={updateTherapy} className="form">
              <input type="hidden" name="id" value={therapy.id} />
              <TherapyFields
                name={therapy.name}
                code={therapy.code ?? ""}
                shortName={therapy.shortName ?? ""}
                kind={therapy.kind}
                takesGoals={therapy.takesGoals}
                therapists={therapists}
                qualifiedIds={therapy.qualifiedIds}
              />
              <button className="button" type="submit">
                Save
              </button>
            </form>
          </DialogButton>

          <form action={setTherapyActive}>
            <input type="hidden" name="id" value={therapy.id} />
            <input type="hidden" name="active" value={therapy.active ? "false" : "true"} />
            <RowSubmit icon="power" label={state.toggleLabel} disabled={!state.canToggle} reason={state.toggleReason} />
          </form>

          <DialogButton
            label="Delete" icon="trash"
            title={`Delete ${therapy.name}?`}
            tone="danger"
            disabled={!state.canDelete}
            disabledReason={state.deleteReason}
          >
            <form action={deleteTherapy} className="form">
              <input type="hidden" name="id" value={therapy.id} />
              <p>
                Delete {therapy.name}? This cannot be undone. A therapy that children are enrolled
                in can only be deactivated.
              </p>
              <button className="button secondary danger" type="submit">
                Delete {therapy.name}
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
        title="Therapies"
        lede="What a child can be enrolled for. Greyed-out buttons are not available right now; hover over one to see why."
        action={
          <DialogButton label="Add new" title="Add a therapy" tone="primary">
            <form action={createTherapy} className="form">
              <TherapyFields therapists={therapists} />
              <button className="button" type="submit">
                Add therapy
              </button>
            </form>
          </DialogButton>
        }
      />
      <ManageStatus error={query.error} notice={query.notice} />

      <ManageTable
        caption="Therapies"
        columns={[
          { key: "name", label: "Name", width: "28%" },
          { key: "type", label: "Type", width: "16%" },
          { key: "goals", label: "Goals", width: "12%" },
          { key: "status", label: "Status", width: "16%" },
        ]}
        rows={rows}
        empty="No therapies yet. Use Add new to create the first one."
      />
    </div>
  );
}
