// Test-only fakes for the administrator list actions (diagnoses, therapies).
//
// The fake database enforces the same rules as the real one: names and short forms are
// unique ignoring case, and only one "Others" row may exist. A test that writes a
// duplicate therefore fails here as it would on the server.
//
// Call installCatalogueMocks() before importing an actions module. It is used only by
// the tests in src/server/**.

import { mock } from "node:test";

export type Role = "ADMIN" | "STAFF" | "SPECIALIST";

export type Row = {
  id: string;
  name: string;
  code: string | null;
  shortName?: string | null;
  active: boolean;
  isOther: boolean;
  sortOrder: number;
  kind?: string;
  takesGoals?: boolean;
};

export const fake = {
  role: "ADMIN" as Role | null,
  rows: [] as Row[],
  usage: new Map<string, number>(),
  reads: 0,
  writes: 0,
  failNext: null as string | null,
  nextId: 1,
  audit: [] as { actorId: string; action: string; entityType: string; entityId: string; before?: unknown; after?: unknown }[],
};

export function resetFake(rows: Row[], role: Role | null = "ADMIN") {
  fake.role = role;
  fake.rows = rows.map((row) => ({ ...row }));
  fake.usage = new Map();
  fake.reads = 0;
  fake.writes = 0;
  fake.failNext = null;
  fake.nextId = 1;
  fake.audit = [];
}

// Plain fields, not constructor parameter properties: Node's type stripping rejects those.
export class RedirectSignal extends Error {
  to: string;
  constructor(to: string) {
    super(`redirect:${to}`);
    this.to = to;
  }
}

export class FakeKnownError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

function comparable(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function enforceUniqueness(rows: Row[], data: Partial<Row>, selfId?: string) {
  const others = rows.filter((row) => row.id !== selfId);
  if (data.name !== undefined) {
    const name = comparable(data.name);
    if (others.some((row) => comparable(row.name) === name)) {
      throw new FakeKnownError("P2002");
    }
  }
  if (data.code) {
    const code = comparable(data.code);
    if (others.some((row) => row.code !== null && comparable(row.code) === code)) {
      throw new FakeKnownError("P2002");
    }
  }
  if (data.shortName) {
    const shortName = comparable(data.shortName);
    if (others.some((row) => row.shortName != null && comparable(row.shortName) === shortName)) {
      throw new FakeKnownError("P2002");
    }
  }
  if (data.isOther && others.some((row) => row.isOther)) {
    throw new FakeKnownError("P2002");
  }
}

function failIfAsked() {
  if (fake.failNext) {
    const code = fake.failNext;
    fake.failNext = null;
    throw new FakeKnownError(code);
  }
}

function table() {
  return {
    async findMany() {
      fake.reads += 1;
      return fake.rows.map((row) => ({ ...row }));
    },
    async findUnique({ where }: { where: { id: string } }) {
      fake.reads += 1;
      const row = fake.rows.find((candidate) => candidate.id === where.id);
      return row ? { ...row } : null;
    },
    async aggregate() {
      fake.reads += 1;
      const orders = fake.rows.map((row) => row.sortOrder);
      return { _max: { sortOrder: orders.length > 0 ? Math.max(...orders) : null } };
    },
    async create({ data }: { data: Partial<Row> & { name: string } }) {
      fake.writes += 1;
      failIfAsked();
      enforceUniqueness(fake.rows, data);
      const row: Row = {
        id: `new${fake.nextId++}`,
        code: null,
        shortName: null,
        active: true,
        isOther: false,
        sortOrder: 0,
        ...data,
      };
      fake.rows.push(row);
      return { ...row };
    },
    async update({ where, data }: { where: { id: string }; data: Partial<Row> }) {
      fake.writes += 1;
      failIfAsked();
      const row = fake.rows.find((candidate) => candidate.id === where.id);
      if (!row) {
        throw new Error(`update of a row that does not exist: ${where.id}`);
      }
      enforceUniqueness(fake.rows, data, where.id);
      Object.assign(row, data);
      return { ...row };
    },
    async delete({ where }: { where: { id: string } }) {
      fake.writes += 1;
      failIfAsked();
      fake.rows = fake.rows.filter((row) => row.id !== where.id);
    },
  };
}

// `extra` adds further tables the actions use (for example therapist links). Each delegate
// must count its own reads and writes in `fake` so the "nothing written" assertions still hold.
export function installCatalogueMocks(options: {
  table: "diagnosis" | "therapy";
  queryModule: string;
  usageExport: string;
  extra?: Record<string, unknown>;
}) {
  const delegate = table();
  const auditLog = {
    async create({ data }: { data: (typeof fake.audit)[number] }) {
      fake.audit.push(data);
      return data;
    },
  };
  const tx = { [options.table]: delegate, auditLog, ...(options.extra ?? {}) };

  mock.module("@/lib/db", {
    namedExports: {
      prisma: {
        ...tx,
        async $transaction(work: (client: typeof tx) => Promise<unknown>) {
          return work(tx);
        },
      },
    },
  });

  mock.module("@/server/auth/guards", {
    namedExports: {
      // Mirrors the real guard: anyone who is not an allowed role is redirected.
      async requireRole(roles: string[]) {
        if (fake.role === null) {
          throw new RedirectSignal("/login");
        }
        if (!roles.includes(fake.role)) {
          throw new RedirectSignal("/forbidden");
        }
        return { id: "user", role: fake.role };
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
        PrismaClientKnownRequestError: FakeKnownError,
      },
    },
  });

  mock.module(options.queryModule, {
    namedExports: {
      [options.usageExport]: async (_client: unknown, id: string) => fake.usage.get(id) ?? 0,
    },
  });
}

export function formOf(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.set(key, value);
  }
  return data;
}

// Runs an action and returns where it redirected to. Fails the test if it did not redirect.
export async function destinationOf(run: () => Promise<void>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RedirectSignal) {
      return error.to;
    }
    throw error;
  }
  throw new Error("expected the action to redirect");
}

export function messageOf(path: string): { kind: "error" | "notice"; text: string } {
  const url = new URL(path, "http://localhost");
  const error = url.searchParams.get("error");
  if (error !== null) {
    return { kind: "error", text: error };
  }
  const notice = url.searchParams.get("notice");
  if (notice !== null) {
    return { kind: "notice", text: notice };
  }
  throw new Error(`no message in ${path}`);
}
