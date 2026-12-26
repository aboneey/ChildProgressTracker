// The audit log: a record of who changed what, written inside the same transaction as the change, so a
// change cannot happen without its record. Rows are never changed or deleted (see the migration).
//
// Sensitive fields are replaced with a marker before anything is written, so the log never holds a UDID,
// contact number, address or password. Only the fields' values are hidden: that a field changed is still
// visible, when it is in before and after.
//
// The pure part (auditRowFor) has no database import, so its rules can be tested on their own.

import type { Prisma } from "@prisma/client";

export const REDACTED = "[redacted]";

// Fields whose values never go into the log. Child fields from the intake (C9), and the password hash.
const REDACTED_FIELDS: readonly string[] = ["udidNumber", "contactNumber", "address", "passwordHash"];

const ACTION = /^[a-z]+(\.[a-z]+)+$/;

// Values the log can hold: plain values only, so every snapshot can be stored as JSON.
export type AuditValues = Record<string, string | number | boolean | null>;

export type AuditEntry = {
  actorId: string;
  /** Dotted lower-case name of the change, for example "child.update" or "user.deactivate". */
  action: string;
  entityType: string;
  entityId: string;
  /** The child the change concerns, when there is one. */
  childId?: string | null;
  /** Values before the change. Leave out for a create. */
  before?: AuditValues;
  /** Values after the change. Leave out for a delete. */
  after?: AuditValues;
};

export type AuditRow = {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  childId: string | null;
  before?: AuditValues;
  after?: AuditValues;
};

function hideSensitive(values: AuditValues | undefined): AuditValues | undefined {
  if (values === undefined) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(values).map(([field, value]) => [
      field,
      REDACTED_FIELDS.includes(field) && value !== null ? REDACTED : value,
    ]),
  );
}

// Checks an entry and returns the row to store. A bad entry is a programming error, so it throws
// rather than writing a row that cannot be read back.
export function auditRowFor(entry: AuditEntry): AuditRow {
  if (!ACTION.test(entry.action)) {
    throw new Error(`Audit action "${entry.action}" must be dotted lower-case, for example "child.update".`);
  }
  for (const [label, value] of [
    ["actor", entry.actorId],
    ["entity type", entry.entityType],
    ["entity", entry.entityId],
  ] as const) {
    if (value.trim() === "") {
      throw new Error(`An audit entry needs an ${label}.`);
    }
  }
  return {
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    childId: entry.childId ?? null,
    before: hideSensitive(entry.before),
    after: hideSensitive(entry.after),
  };
}

type Writer = Pick<Prisma.TransactionClient, "auditLog">;

// Call this inside the transaction that makes the change, so the change and its record succeed or fail together.
export async function writeAudit(tx: Writer, entry: AuditEntry): Promise<void> {
  const row = auditRowFor(entry);
  await tx.auditLog.create({ data: row });
}
