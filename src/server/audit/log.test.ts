import assert from "node:assert/strict";
import test from "node:test";
import { auditRowFor, REDACTED, writeAudit, type AuditEntry } from "./log.ts";

const base: AuditEntry = {
  actorId: "user-1",
  action: "child.update",
  entityType: "Child",
  entityId: "child-1",
  childId: "child-1",
};

test("a change is recorded with who made it, what changed, and the child it concerns", () => {
  const row = auditRowFor({ ...base, before: { name: "Aarav" }, after: { name: "Aarav Sharma" } });
  assert.deepEqual(row, {
    actorId: "user-1",
    action: "child.update",
    entityType: "Child",
    entityId: "child-1",
    childId: "child-1",
    before: { name: "Aarav" },
    after: { name: "Aarav Sharma" },
  });
});

test("a change with no child, and a create with no before values, are recorded without those fields", () => {
  const row = auditRowFor({ actorId: "user-1", action: "user.create", entityType: "User", entityId: "user-9", after: { role: "STAFF" } });
  assert.equal(row.childId, null);
  assert.equal(row.before, undefined);
  assert.deepEqual(row.after, { role: "STAFF" });
});

test("the UDID, contact number and address never reach the log, but a change to them is still visible", () => {
  const row = auditRowFor({
    ...base,
    before: { udidNumber: "TS141022022004819", contactNumber: "9876543210", address: "Plot 12", name: "Aarav" },
    after: { udidNumber: "TS141022022004810", contactNumber: null, address: "Plot 12", name: "Aarav" },
  });
  assert.equal(row.before?.udidNumber, REDACTED);
  assert.equal(row.before?.contactNumber, REDACTED);
  assert.equal(row.before?.address, REDACTED);
  assert.equal(row.after?.udidNumber, REDACTED);
  assert.equal(row.after?.contactNumber, null, "an empty field stays empty, so clearing it is visible");
  assert.equal(row.before?.name, "Aarav", "fields that are not sensitive are kept");
  assert.equal(JSON.stringify(row).includes("TS1410"), false);
  assert.equal(JSON.stringify(row).includes("9876543210"), false);
});

test("a password hash never reaches the log", () => {
  const row = auditRowFor({ actorId: "user-1", action: "user.password", entityType: "User", entityId: "user-2", before: { passwordHash: "$2b$hash" } });
  assert.equal(row.before?.passwordHash, REDACTED);
  assert.equal(JSON.stringify(row).includes("$2b$hash"), false);
});

test("an action must be dotted and lower-case, so the log can be searched by area", () => {
  for (const action of ["child.update", "user.password.change", "therapy.goal.add"]) {
    assert.doesNotThrow(() => auditRowFor({ ...base, action }), action);
  }
  for (const action of ["update", "Child.update", "child update", "child.", ".update", ""]) {
    assert.throws(() => auditRowFor({ ...base, action }), /dotted lower-case/, action);
  }
});

test("an entry must name who acted and what was changed", () => {
  assert.throws(() => auditRowFor({ ...base, actorId: " " }), /needs an actor/);
  assert.throws(() => auditRowFor({ ...base, entityType: "" }), /needs an entity type/);
  assert.throws(() => auditRowFor({ ...base, entityId: "" }), /needs an entity/);
});

test("writeAudit adds the row through the transaction it is given", async () => {
  const written: unknown[] = [];
  const tx = {
    auditLog: {
      async create({ data }: { data: unknown }) {
        written.push(data);
        return data;
      },
    },
  };
  await writeAudit(tx as never, { ...base, after: { name: "Aarav" } });
  assert.equal(written.length, 1);
  assert.deepEqual(written[0], auditRowFor({ ...base, after: { name: "Aarav" } }));
});

test("a bad entry is refused before anything is written", async () => {
  let writes = 0;
  const tx = {
    auditLog: {
      async create() {
        writes += 1;
      },
    },
  };
  await assert.rejects(writeAudit(tx as never, { ...base, action: "bad" }), /dotted lower-case/);
  assert.equal(writes, 0);
});
