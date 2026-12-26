import type { ReactNode } from "react";

// Layout for administrator "manage a list" screens: a heading with the add button at
// the top right, a status line, then a table with one row per item and its actions on
// the right. It is plain markup so every list (branches, therapies, diagnoses) looks
// and behaves the same. On narrow screens the stylesheet turns each row into a card.
//
// Layout rules that keep the screen still when something changes:
//  - Column widths are fixed (table-layout: fixed), so a row changing its text or
//    buttons never resizes the columns.
//  - Every row renders the same action slots, in the same places. A control that cannot
//    be used is disabled rather than removed.
//  - The status line has a reserved height, so a message appearing does not push the
//    table down.

export function ManageHeader({
  title,
  lede,
  action,
}: {
  title: string;
  lede: string;
  /** Usually the "Add new" button. Shown at the top right. */
  action?: ReactNode;
}) {
  return (
    <div className="manage-head">
      <div>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
      </div>
      {action ? <div className="manage-add">{action}</div> : null}
    </div>
  );
}

export function ManageStatus({ error, notice }: { error?: string; notice?: string }) {
  return (
    <div className="manage-status">
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

export type ManageColumn = {
  key: string;
  label: string;
  /** Fixed width of the column, for example "26%". The Actions column takes the rest. */
  width: string;
};

export type ManageRow = {
  id: string;
  /** One value per column, in the same order as `columns`. */
  cells: ReactNode[];
  /** Buttons for the right-hand Actions column, in the order they should appear. */
  actions: ReactNode;
  /** Dims the row, for example for a deactivated item. */
  muted?: boolean;
};

export function ManageTable({
  caption,
  columns,
  rows,
  empty,
}: {
  /** Describes the table to screen readers. Not shown. */
  caption: string;
  columns: ManageColumn[];
  rows: ManageRow[];
  /** Shown instead of the table when there are no rows. */
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="panel">
        <p>{empty}</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="manage-table">
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: column.width }} />
          ))}
          <col />
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">
                {column.label}
              </th>
            ))}
            <th scope="col" className="manage-actions-head">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={row.muted ? "is-muted" : undefined}>
              {row.cells.map((cell, index) => (
                <td key={columns[index].key} data-label={columns[index].label}>
                  {cell}
                </td>
              ))}
              <td className="manage-actions" data-label="Actions">
                <div className="row-actions">{row.actions}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
