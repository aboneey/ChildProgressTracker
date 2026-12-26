import assert from "node:assert/strict";
import { mock, test } from "node:test";

// These tests load the real actions with their dependencies replaced, so they prove
// what the actions do: who may call them, and what they write.

type Branch = { id: string; name: string; active: boolean; sortOrder: number };

const state = {
  role: "ADMIN" as "ADMIN" | "STAFF" | "SPECIALIST" | null,
  branches: [] as Branch[],
  childCounts: new Map<string, number>(),
  dbCalls: 0,
  failNextWith: null as { code: string } | null,
  nextId: 1,
  audit: [] as { actorId: string; action: string; entityType: string; before?: unknown; after?: unknown }[],
};

// Plain fields, not constructor parameter properties: Node's type stripping rejects those.
class RedirectSignal extends Error {
  to: string;
  constructor(to: string) {
    super(`redirect:${to}`);
    this.to = to;
  }
}

class FakePrismaKnownError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

function reset(role: typeof state.role = "ADMIN") {
  state.role = role;
  state.branches = [
    { id: "a", name: "Attapur", active: true, sortOrder: 10 },
    { id: "s", name: "Shamshabad", active: true, sortOrder: 20 },
  ];
  state.childCounts = new Map();
  state.dbCalls = 0;
  state.failNextWith = null;
  state.nextId = 1;
  state.audit = [];
}

const tx = {
  branch: {
    async findMany() {
      state.dbCalls += 1;
      return state.branches.map(({ id, name, active }) => ({ id, name, active }));
    },
    async aggregate() {
      state.dbCalls += 1;
      const max = state.branches.reduce((top, row) => Math.max(top, row.sortOrder), 0);
      return { _max: { sortOrder: state.branches.length ? max : null } };
    },
    async create({ data }: { data: { name: string; sortOrder: number } }) {
      state.dbCalls += 1;
      if (state.failNextWith) {
        throw new FakePrismaKnownError(state.failNextWith.code);
      }
      const row = { id: `new${state.nextId++}`, active: true, ...data };
      state.branches.push(row);
      return row;
    },
    async update({ where, data }: { where: { id: string }; data: Partial<Branch> }) {
      state.dbCalls += 1;
      if (state.failNextWith) {
        throw new FakePrismaKnownError(state.failNextWith.code);
      }
      const row = state.branches.find((branch) => branch.id === where.id);
      assert.ok(row, "update of a missing row");
      Object.assign(row, data);
      return row;
    },
    async delete({ where }: { where: { id: string } }) {
      state.dbCalls += 1;
      state.branches = state.branches.filter((branch) => branch.id !== where.id);
    },
  },
  auditLog: {
    async create({ data }: { data: (typeof state.audit)[number] }) {
      state.audit.push(data);
      return data;
    },
  },
};

mock.module("@/lib/db", {
  namedExports: {
    prisma: {
      async $transaction<T>(work: (client: typeof tx) => Promise<T>) {
        state.dbCalls += 1;
        return work(tx);
      },
    },
  },
});

mock.module("@/server/auth/guards", {
  namedExports: {
    // Mirrors the real guard: anyone who is not an allowed role is redirected, which
    // works by throwing.
    async requireRole(roles: string[]) {
      if (state.role === null) {
        throw new RedirectSignal("/login");
      }
      if (!roles.includes(state.role)) {
        throw new RedirectSignal("/forbidden");
      }
      return { id: "user", role: state.role };
    },
  },
});

mock.module("next/navigation", {
  namedExports: {
    redirect(to: string): never {
      throw new RedirectSignal(to);
    },
  },
});

mock.module("@prisma/client", {
  namedExports: {
    Prisma: {
      TransactionIsolationLevel: { Serializable: "Serializable" },
      PrismaClientKnownRequestError: FakePrismaKnownError,
    },
  },
});

mock.module("./query", {
  namedExports: {
    async countChildrenInBranch(_client: unknown, id: string) {
      return state.childCounts.get(id) ?? 0;
    },
  },
});

const actions = await import("./actions.ts");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.set(key, value);
  }
  return data;
}

async function outcome(run: () => Promise<void>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RedirectSignal) {
      return error.to;
    }
    throw error;
  }
  assert.fail("expected the action to redirect");
}

function messageOf(path: string): { kind: string; text: string } {
  const url = new URL(path, "http://localhost");
  for (const kind of ["error", "notice"]) {
    const value = url.searchParams.get(kind);
    if (value !== null) {
      return { kind, text: value };
    }
  }
  assert.fail(`no message in ${path}`);
}

const everyAction = [
  ["createBranch", () => actions.createBranch(form({ name: "Gachibowli" }))],
  ["renameBranch", () => actions.renameBranch(form({ id: "a", name: "Renamed" }))],
  ["setBranchActive", () => actions.setBranchActive(form({ id: "a", active: "false" }))],
  ["deleteBranch", () => actions.deleteBranch(form({ id: "a" }))],
] as const;

// ---- who may call the actions ----

for (const [name, call] of everyAction) {
  test(`${name}: a signed-out visitor is sent to sign in and nothing is read or written`, async () => {
    reset(null);
    assert.equal(await outcome(call), "/login");
    assert.equal(state.dbCalls, 0);
    assert.equal(state.branches.length, 2);
  });

  for (const role of ["STAFF", "SPECIALIST"] as const) {
    test(`${name}: a ${role} account is refused and nothing is read or written`, async () => {
      reset(role);
      assert.equal(await outcome(call), "/forbidden");
      assert.equal(state.dbCalls, 0);
      assert.deepEqual(
        state.branches.map((branch) => [branch.name, branch.active]),
        [
          ["Attapur", true],
          ["Shamshabad", true],
        ],
      );
    });
  }
}

// ---- audit ----

test("each branch change is recorded with who made it, and what changed", async () => {
  reset();
  await outcome(() => actions.createBranch(form({ name: "Gachibowli" })));
  await outcome(() => actions.renameBranch(form({ id: "a", name: "Attapur Main" })));
  await outcome(() => actions.setBranchActive(form({ id: "s", active: "false" })));
  assert.deepEqual(
    state.audit.map((row) => [row.action, row.entityType, row.actorId]),
    [
      ["branch.create", "Branch", "user"],
      ["branch.update", "Branch", "user"],
      ["branch.deactivate", "Branch", "user"],
    ],
  );
  assert.deepEqual(state.audit[1].before, { name: "Attapur" });
  assert.deepEqual(state.audit[1].after, { name: "Attapur Main" });
});

test("a refused change writes no audit entry", async () => {
  reset();
  await outcome(() => actions.createBranch(form({ name: "attapur" })));
  assert.equal(state.audit.length, 0);
});

// ---- create ----

test("an administrator can add a branch, placed after the existing ones", async () => {
  reset();
  const to = await outcome(() => actions.createBranch(form({ name: "  Gachibowli  " })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Added Gachibowli." });
  const added = state.branches.find((branch) => branch.name === "Gachibowli");
  assert.ok(added);
  assert.equal(added.active, true);
  assert.equal(added.sortOrder, 30);
});

test("the first branch ever added starts the order at 10", async () => {
  reset();
  state.branches = [];
  await outcome(() => actions.createBranch(form({ name: "Main" })));
  assert.equal(state.branches[0].sortOrder, 10);
});

test("adding a duplicate name is refused whatever its case, and nothing is written", async () => {
  reset();
  const to = await outcome(() => actions.createBranch(form({ name: "attapur" })));
  assert.equal(messageOf(to).kind, "error");
  assert.match(messageOf(to).text, /already exists/);
  assert.equal(state.branches.length, 2);
});

test("adding a blank name is refused", async () => {
  reset();
  const to = await outcome(() => actions.createBranch(form({ name: "   " })));
  assert.match(messageOf(to).text, /Enter a branch name/);
  assert.equal(state.branches.length, 2);
});

test("if the database reports a duplicate that raced past the check, the person sees a clear message", async () => {
  reset();
  state.failNextWith = { code: "P2002" };
  const to = await outcome(() => actions.createBranch(form({ name: "Gachibowli" })));
  assert.deepEqual(messageOf(to), {
    kind: "error",
    text: "A branch with this name already exists.",
  });
});

test("if two administrators collide, the person is asked to try again", async () => {
  reset();
  state.failNextWith = { code: "P2034" };
  const to = await outcome(() => actions.createBranch(form({ name: "Gachibowli" })));
  assert.match(messageOf(to).text, /Try again/);
});

test("an unexpected database error is not hidden", async () => {
  reset();
  state.failNextWith = { code: "P9999" };
  await assert.rejects(
    () => actions.createBranch(form({ name: "Gachibowli" })),
    (error: unknown) => error instanceof FakePrismaKnownError && error.code === "P9999",
  );
});

// ---- rename ----

test("an administrator can rename a branch", async () => {
  reset();
  const to = await outcome(() => actions.renameBranch(form({ id: "a", name: "Attapur Main" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Renamed to Attapur Main." });
  assert.equal(state.branches.find((branch) => branch.id === "a")?.name, "Attapur Main");
});

test("a branch can be saved with only its capitalisation changed", async () => {
  reset();
  const to = await outcome(() => actions.renameBranch(form({ id: "a", name: "ATTAPUR" })));
  assert.equal(messageOf(to).kind, "notice");
  assert.equal(state.branches.find((branch) => branch.id === "a")?.name, "ATTAPUR");
});

test("renaming to another branch's name is refused", async () => {
  reset();
  const to = await outcome(() => actions.renameBranch(form({ id: "a", name: "shamshabad" })));
  assert.match(messageOf(to).text, /already exists/);
  assert.equal(state.branches.find((branch) => branch.id === "a")?.name, "Attapur");
});

test("renaming a branch that no longer exists gives a clear message", async () => {
  reset();
  const to = await outcome(() => actions.renameBranch(form({ id: "gone", name: "Anything" })));
  assert.match(messageOf(to).text, /not found/);
});

test("renaming with no id is treated as not found, not as a crash", async () => {
  reset();
  const to = await outcome(() => actions.renameBranch(form({ name: "Anything" })));
  assert.match(messageOf(to).text, /not found/);
});

// ---- deactivate / activate ----

test("an administrator can deactivate a branch while another stays active", async () => {
  reset();
  const to = await outcome(() => actions.setBranchActive(form({ id: "a", active: "false" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Attapur is deactivated." });
  assert.equal(state.branches.find((branch) => branch.id === "a")?.active, false);
});

test("the last active branch cannot be deactivated", async () => {
  reset();
  state.branches[1].active = false;
  const to = await outcome(() => actions.setBranchActive(form({ id: "a", active: "false" })));
  assert.match(messageOf(to).text, /at least one active branch/);
  assert.equal(state.branches.find((branch) => branch.id === "a")?.active, true);
});

test("a deactivated branch can be activated again", async () => {
  reset();
  state.branches[0].active = false;
  const to = await outcome(() => actions.setBranchActive(form({ id: "a", active: "true" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Attapur is active." });
  assert.equal(state.branches.find((branch) => branch.id === "a")?.active, true);
});

test("a branch with children can still be deactivated", async () => {
  reset();
  state.childCounts.set("a", 9);
  await outcome(() => actions.setBranchActive(form({ id: "a", active: "false" })));
  assert.equal(state.branches.find((branch) => branch.id === "a")?.active, false);
});

test("anything other than the word true for active is treated as deactivate, never as activate", async () => {
  reset();
  state.branches[0].active = false;
  await outcome(() => actions.setBranchActive(form({ id: "s", active: "yes" })));
  // Shamshabad is the only active branch, so the request is refused rather than applied.
  assert.equal(state.branches.find((branch) => branch.id === "s")?.active, true);
});

test("deactivating a branch that no longer exists gives a clear message", async () => {
  reset();
  const to = await outcome(() => actions.setBranchActive(form({ id: "gone", active: "false" })));
  assert.match(messageOf(to).text, /not found/);
});

// ---- delete ----

test("an administrator can delete an unused branch", async () => {
  reset();
  const to = await outcome(() => actions.deleteBranch(form({ id: "a" })));
  assert.deepEqual(messageOf(to), { kind: "notice", text: "Deleted Attapur." });
  assert.deepEqual(
    state.branches.map((branch) => branch.id),
    ["s"],
  );
});

test("a branch that children belong to is not deleted", async () => {
  reset();
  state.childCounts.set("a", 4);
  const to = await outcome(() => actions.deleteBranch(form({ id: "a" })));
  assert.match(messageOf(to).text, /4 children belong to Attapur/);
  assert.equal(state.branches.length, 2);
});

test("the only active branch is not deleted even with no children", async () => {
  reset();
  state.branches[1].active = false;
  const to = await outcome(() => actions.deleteBranch(form({ id: "a" })));
  assert.match(messageOf(to).text, /at least one active branch/);
  assert.equal(state.branches.length, 2);
});

test("an inactive unused branch can be deleted", async () => {
  reset();
  state.branches[1].active = false;
  await outcome(() => actions.deleteBranch(form({ id: "s" })));
  assert.deepEqual(
    state.branches.map((branch) => branch.id),
    ["a"],
  );
});

test("deleting a branch that no longer exists gives a clear message", async () => {
  reset();
  const to = await outcome(() => actions.deleteBranch(form({ id: "gone" })));
  assert.match(messageOf(to).text, /not found/);
  assert.equal(state.branches.length, 2);
});
