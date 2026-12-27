import assert from "node:assert/strict";
import { test } from "node:test";
import {
  destinationOf,
  fake,
  formOf,
  installCatalogueMocks,
  messageOf,
  resetFake,
  type Row,
  type Role,
} from "@/test-support/catalogue-fakes.ts";

// Therapist qualifications. The therapy actions only read them, to refuse a delete.
const staff = [
  { id: "asha", name: "Asha Rao", active: true },
  { id: "iyer", name: "S. Iyer", active: true },
  { id: "left", name: "Left Staff", active: false },
];

const people = {
  links: [] as { userId: string; therapyId: string }[],
  users: staff.map((person) => ({ ...person })),
};

// The therapist accounts and their qualifications, as the actions read them. The fake returns every account; the
// actions apply the rules themselves.
const extra = {
  user: {
    async findMany() {
      fake.reads += 1;
      return people.users.map((person) => ({ ...person }));
    },
  },
  therapistTherapy: {
    async count({ where }: { where: { therapyId: string } }) {
      fake.reads += 1;
      return people.links.filter((link) => link.therapyId === where.therapyId).length;
    },
    async findMany({ where }: { where: { therapyId: string } }) {
      fake.reads += 1;
      return people.links.filter((link) => link.therapyId === where.therapyId).map((link) => ({ userId: link.userId }));
    },
    async deleteMany({ where }: { where: { therapyId: string; userId: { notIn: string[] } } }) {
      fake.writes += 1;
      people.links = people.links.filter(
        (link) => !(link.therapyId === where.therapyId && !where.userId.notIn.includes(link.userId)),
      );
    },
    async createMany({ data }: { data: { userId: string; therapyId: string }[] }) {
      fake.writes += 1;
      people.links.push(...data.map((row) => ({ userId: row.userId, therapyId: row.therapyId })));
    },
  },
};

installCatalogueMocks({
  table: "therapy",
  queryModule: "@/server/therapies/query",
  usageExport: "countChildrenUsingTherapy",
  extra,
});

const actions = await import("./actions.ts");

const seed: Row[] = [
  { id: "pt", name: "Physiotherapy", code: "PT", shortName: "Physio", active: true, isOther: false, sortOrder: 10, kind: "THERAPY", takesGoals: true },
  { id: "ss", name: "Special school", code: null, shortName: null, active: true, isOther: false, sortOrder: 80, kind: "EDUCATION", takesGoals: false },
  { id: "other", name: "Others / specify", code: null, shortName: null, active: true, isOther: true, sortOrder: 100, kind: "OTHER", takesGoals: false },
];

function fresh(role: Role | null = "ADMIN") {
  resetFake(seed, role);
  people.links = [];
  people.users = staff.map((person) => ({ ...person }));
}

// A form with several values for one field, as the therapist check boxes send them.
function formWith(fields: Record<string, string>, multi: Record<string, string[]>): FormData {
  const data = formOf(fields);
  for (const [key, values] of Object.entries(multi)) {
    for (const value of values) {
      data.append(key, value);
    }
  }
  return data;
}


const BUILT_IN = /built in/;

// ---- who may call the actions ----

const everyAction: [string, () => Promise<void>][] = [
  ["createTherapy", () => actions.createTherapy(formOf({ name: "Music", kind: "THERAPY", takesGoals: "on" }))],
  ["updateTherapy", () => actions.updateTherapy(formOf({ id: "pt", name: "Physio", code: "PT", kind: "THERAPY" }))],
  ["setTherapyActive", () => actions.setTherapyActive(formOf({ id: "pt", active: "false" }))],
  ["deleteTherapy", () => actions.deleteTherapy(formOf({ id: "ss" }))],
];

for (const [name, call] of everyAction) {
  test(`${name}: a signed-out visitor is sent to sign in, and nothing is read or written`, async () => {
    fresh(null);
    assert.equal(await destinationOf(call), "/login");
    assert.equal(fake.reads, 0);
    assert.equal(fake.writes, 0);
  });

  for (const role of ["STAFF", "SPECIALIST"] as const) {
    test(`${name}: a ${role} account is refused, and nothing is read or written`, async () => {
      fresh(role);
      assert.equal(await destinationOf(call), "/forbidden");
      assert.equal(fake.reads, 0);
      assert.equal(fake.writes, 0);
      assert.equal(fake.rows.length, seed.length);
    });
  }
}

// ---- qualified therapists ----

test("therapists chosen when a therapy is added are qualified for it, and the choice is audited", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createTherapy(
      formWith({ name: "Music therapy", kind: "THERAPY", takesGoals: "on" }, { therapist: ["asha", "iyer"] }),
    ),
  );
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Added Music therapy." });
  const added = fake.rows.find((row) => row.name === "Music therapy");
  assert.deepEqual(
    people.links.filter((link) => link.therapyId === added?.id).map((link) => link.userId).sort(),
    ["asha", "iyer"],
  );
  assert.equal((fake.audit[0].after as { qualifiedTherapists: string }).qualifiedTherapists, "asha,iyer");
});

test("editing a therapy makes exactly the chosen therapists qualified: an unticked one is removed", async () => {
  fresh();
  people.links = [{ userId: "asha", therapyId: "pt" }];
  const to = await destinationOf(() =>
    actions.updateTherapy(
      formWith({ id: "pt", name: "Physiotherapy", code: "PT", kind: "THERAPY", takesGoals: "on" }, { therapist: ["iyer"] }),
    ),
  );
  assert.equal(messageOf(to).kind, "notice");
  assert.deepEqual(people.links.filter((link) => link.therapyId === "pt").map((link) => link.userId), ["iyer"]);
  const entry = fake.audit.find((row) => row.action === "therapy.update");
  assert.equal((entry?.before as { qualifiedTherapists: string }).qualifiedTherapists, "asha");
  assert.equal((entry?.after as { qualifiedTherapists: string }).qualifiedTherapists, "iyer");
});

test("a deactivated therapist cannot be newly qualified, and nothing is written when that is refused", async () => {
  fresh();
  const writes = fake.writes;
  const to = await destinationOf(() =>
    actions.updateTherapy(formWith({ id: "pt", name: "Physiotherapy", kind: "THERAPY" }, { therapist: ["left"] })),
  );
  assert.match(messageOf(to).text, /deactivated, so cannot be newly qualified/);
  assert.equal(people.links.length, 0);
  assert.equal(fake.writes, writes);
});

test("a deactivated therapist who is already qualified stays qualified until unticked", async () => {
  fresh();
  people.links = [{ userId: "left", therapyId: "pt" }];
  await destinationOf(() =>
    actions.updateTherapy(formWith({ id: "pt", name: "Physiotherapy", kind: "THERAPY", takesGoals: "on" }, { therapist: ["left"] })),
  );
  assert.deepEqual(people.links.filter((link) => link.therapyId === "pt").map((link) => link.userId), ["left"]);
});

// ---- audit ----

test("therapy changes are recorded with who made them, and a refused change is not", async () => {
  fresh();
  await destinationOf(() => actions.createTherapy(formOf({ name: "Music therapy", kind: "THERAPY", takesGoals: "on" })));
  await destinationOf(() => actions.setTherapyActive(formOf({ id: "ss", active: "false" })));
  await destinationOf(() => actions.createTherapy(formOf({ name: "physiotherapy", kind: "THERAPY" })));
  assert.deepEqual(
    fake.audit.map((row) => [row.action, row.entityType, row.actorId]),
    [
      ["therapy.create", "Therapy", "user"],
      ["therapy.deactivate", "Therapy", "user"],
    ],
  );
  assert.equal(fake.audit[1].entityId, "ss");
});

test("an edit records the name before and after", async () => {
  fresh();
  await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "pt", name: "Physio", code: "PT", shortName: "Physio", kind: "THERAPY", takesGoals: "on" })),
  );
  const entry = fake.audit[0];
  assert.equal(entry.action, "therapy.update");
  assert.equal((entry.before as { name: string }).name, "Physiotherapy");
  assert.equal((entry.after as { name: string }).name, "Physio");
});

// ---- add ----

test("an administrator can add a therapy with its type, placed after the existing ones", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "  Music therapy ", code: "", kind: "THERAPY", takesGoals: "on" })),
  );
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Added Music therapy." });
  const added = fake.rows.find((row) => row.name === "Music therapy");
  assert.ok(added);
  assert.equal(added.kind, "THERAPY");
  assert.equal(added.takesGoals, true);
  assert.equal(added.isOther, false);
  assert.equal(added.sortOrder, 110);
});

test("the chip label is stored with the therapy, and a label another therapy uses is refused", async () => {
  fresh();
  await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Music therapy", shortName: "Music", kind: "THERAPY", takesGoals: "on" })),
  );
  assert.equal(fake.rows.find((row) => row.name === "Music therapy")?.shortName, "Music");

  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Physical play", shortName: " physio ", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, /already used/);
  assert.equal(fake.rows.some((row) => row.name === "Physical play"), false);
});

test("a therapy with no goals is stored that way when the box is not ticked", async () => {
  fresh();
  await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Yoga", kind: "TRAINING" })),
  );
  const added = fake.rows.find((row) => row.name === "Yoga");
  assert.equal(added?.takesGoals, false);
  assert.equal(added?.kind, "TRAINING");
});

test("a type other than therapy, education or training is refused", async () => {
  fresh();
  for (const kind of ["OTHER", "PHYSIO", ""]) {
    const to = await destinationOf(() =>
      actions.createTherapy(formOf({ name: `Try ${kind || "blank"}`, kind })),
    );
    assert.match(messageOf(to).text, /Choose a type/, kind);
  }
  assert.equal(fake.writes, 0);
});

test("a name already used in another capitalisation is refused", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "physiotherapy", kind: "THERAPY" })),
  );
  assert.equal(messageOf(to).text, 'A therapy named "Physiotherapy" already exists.');
  assert.equal(fake.writes, 0);
});

test("trying to add a second Others / specify is refused by name", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "others / specify", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, /already exists/);
  assert.equal(fake.writes, 0);
});

test("a short form already used by another therapy is refused", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Physical play", code: "pt", kind: "THERAPY" })),
  );
  assert.equal(messageOf(to).text, 'The short form "PT" is already used.');
});

test("if the database reports a duplicate that raced past the check, the person sees a clear message", async () => {
  fresh();
  fake.failNext = "P2002";
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Music", kind: "THERAPY", takesGoals: "on" })),
  );
  assert.deepEqual(messageOf(to), {
    kind: "error",
    text: "A therapy with this name or short form already exists.",
  });
});

test("if two administrators collide, the person is asked to try again", async () => {
  fresh();
  fake.failNext = "P2034";
  const to = await destinationOf(() =>
    actions.createTherapy(formOf({ name: "Music", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, /Try again/);
});

// ---- edit ----

test("an administrator can change a therapy's name, short form, type and goals setting", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateTherapy(
      formOf({ id: "ss", name: "Special school", code: "SS", kind: "TRAINING", takesGoals: "on" }),
    ),
  );
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Saved Special school." });
  const row = fake.rows.find((candidate) => candidate.id === "ss");
  assert.equal(row?.code, "SS");
  assert.equal(row?.kind, "TRAINING");
  assert.equal(row?.takesGoals, true);
});

test("unticking takes goals stores false", async () => {
  fresh();
  await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "pt", name: "Physiotherapy", code: "PT", kind: "THERAPY" })),
  );
  assert.equal(fake.rows.find((row) => row.id === "pt")?.takesGoals, false);
});

test("a therapy cannot be given the reserved OTHER type when edited", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "pt", name: "Physiotherapy", kind: "OTHER" })),
  );
  assert.match(messageOf(to).text, /Choose a type/);
  assert.equal(fake.rows.find((row) => row.id === "pt")?.kind, "THERAPY");
});

test("the built-in Others row cannot be edited", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "other", name: "Other", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.find((row) => row.id === "other")?.name, "Others / specify");
});

test("renaming to another therapy's name is refused and the row is unchanged", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "pt", name: "special school", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, /already exists/);
  assert.equal(fake.rows.find((row) => row.id === "pt")?.name, "Physiotherapy");
});

test("editing a therapy that no longer exists gives a clear message", async () => {
  fresh();
  const to = await destinationOf(() =>
    actions.updateTherapy(formOf({ id: "gone", name: "Anything", kind: "THERAPY" })),
  );
  assert.match(messageOf(to).text, /not found/);
});

// ---- deactivate / activate ----

test("an administrator can deactivate a therapy and activate it again", async () => {
  fresh();
  const off = await destinationOf(() => actions.setTherapyActive(formOf({ id: "pt", active: "false" })));
  assert.deepEqual(messageOf(off), { kind: "notice", text: "Physiotherapy is deactivated." });
  assert.equal(fake.rows.find((row) => row.id === "pt")?.active, false);

  await destinationOf(() => actions.setTherapyActive(formOf({ id: "pt", active: "true" })));
  assert.equal(fake.rows.find((row) => row.id === "pt")?.active, true);
});

test("a therapy that children are enrolled in can still be deactivated", async () => {
  fresh();
  fake.usage.set("pt", 12);
  await destinationOf(() => actions.setTherapyActive(formOf({ id: "pt", active: "false" })));
  assert.equal(fake.rows.find((row) => row.id === "pt")?.active, false);
});

test("the built-in Others row cannot be deactivated", async () => {
  fresh();
  const to = await destinationOf(() => actions.setTherapyActive(formOf({ id: "other", active: "false" })));
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.find((row) => row.id === "other")?.active, true);
});

// ---- delete ----

test("an administrator can delete a therapy that nothing uses", async () => {
  fresh();
  const to = await destinationOf(() => actions.deleteTherapy(formOf({ id: "ss" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Deleted Special school." });
  assert.equal(fake.rows.some((row) => row.id === "ss"), false);
});

test("a therapy that children use is not deleted, and the reason says to deactivate it", async () => {
  fresh();
  fake.usage.set("ss", 3);
  const to = await destinationOf(() => actions.deleteTherapy(formOf({ id: "ss" })));
  assert.equal(messageOf(to).text, "3 children use this therapy. Deactivate it instead.");
  assert.equal(fake.rows.some((row) => row.id === "ss"), true);
});

test("if the database refuses the delete because therapists still depend on it, the person is told to deactivate instead", async () => {
  fresh();
  fake.failNext = "P2003";
  const to = await destinationOf(() => actions.deleteTherapy(formOf({ id: "pt" })));
  assert.match(messageOf(to).text, /still used by other records/);
  assert.equal(fake.rows.some((row) => row.id === "pt"), true);
});

test("the built-in Others row cannot be deleted", async () => {
  fresh();
  const to = await destinationOf(() => actions.deleteTherapy(formOf({ id: "other" })));
  assert.match(messageOf(to).text, BUILT_IN);
  assert.equal(fake.rows.some((row) => row.id === "other"), true);
});


// ---- therapists are not managed on this screen ----

test("a therapy cannot be deleted while therapists are qualified for it, and the message says what to do", async () => {
  fresh();
  people.links = [{ userId: "asha", therapyId: "pt" }];
  const to = await destinationOf(() => actions.deleteTherapy(formOf({ id: "pt" })));
  assert.match(messageOf(to).text, /^1 therapist is qualified for this therapy\./);
  assert.equal(fake.rows.some((row) => row.id === "pt"), true);
});

test("a therapy with no qualified therapists can be deleted", async () => {
  fresh();
  await destinationOf(() => actions.deleteTherapy(formOf({ id: "pt" })));
  assert.equal(fake.rows.some((row) => row.id === "pt"), false);
});

test("saving a therapy with no therapist ticked clears its qualifications, because the form always sends the chosen set", async () => {
  fresh();
  people.links = [{ userId: "asha", therapyId: "pt" }];
  await destinationOf(() => actions.updateTherapy(formOf({ id: "pt", name: "Physiotherapy", kind: "THERAPY" })));
  assert.deepEqual(people.links, []);
});

test("creating a therapy ignores any therapist fields posted with it", async () => {
  fresh();
  const data = formOf({ name: "Music therapy", kind: "THERAPY", takesGoals: "on" });
  data.append("therapistId", "asha");
  await destinationOf(() => actions.createTherapy(data));
  assert.equal(people.links.length, 0);
  assert.equal(fake.rows.some((row) => row.name === "Music therapy"), true);
});
