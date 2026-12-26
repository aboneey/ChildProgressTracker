import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";

// The branch screen must only be reachable by a signed-in administrator. Two things
// guarantee that, and they are checked in two different ways:
//
//  1. The behaviour of the real sign-in guard (src/server/auth/guards.ts), run here with
//     only the current-user lookup and redirect replaced.
//  2. The wiring: that the admin layout and the branch page each call that guard for
//     administrators, and that the page does so before it reads any branch.
//
// Part 2 reads the source files because Node's test runner cannot load .tsx files, and
// the alternative (moving every guard into a shared helper) would change unrelated
// screens just to make this testable. It is a structural check, not a rendering test:
// it fails if someone removes or reorders the guard, but it does not run the page.

type Role = "ADMIN" | "STAFF" | "SPECIALIST";
const state: { user: { role: Role } | null } = { user: null };

// Plain fields, not constructor parameter properties: Node's type stripping rejects those.
class RedirectSignal extends Error {
  to: string;
  constructor(to: string) {
    super(`redirect:${to}`);
    this.to = to;
  }
}

mock.module("next/navigation", {
  namedExports: {
    redirect(to: string): never {
      throw new RedirectSignal(to);
    },
  },
});

mock.module("@/server/auth/current-user", {
  namedExports: {
    async getCurrentUser() {
      return state.user;
    },
  },
});

const { requireRole } = await import("../auth/guards.ts");

async function destination(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RedirectSignal) {
      return error.to;
    }
    throw error;
  }
  return null;
}

// ---- 1. the real guard ----

test("the guard sends a signed-out visitor to sign in", async () => {
  state.user = null;
  assert.equal(await destination(() => requireRole(["ADMIN"])), "/login");
});

for (const role of ["STAFF", "SPECIALIST"] as const) {
  test(`the guard refuses a ${role} account for an administrator-only screen`, async () => {
    state.user = { role };
    assert.equal(await destination(() => requireRole(["ADMIN"])), "/forbidden");
  });
}

test("the guard lets an administrator through", async () => {
  state.user = { role: "ADMIN" };
  assert.equal(await destination(() => requireRole(["ADMIN"])), null);
});

// ---- 2. the wiring ----

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const layout = source("../../app/(portal)/admin/layout.tsx");
const page = source("../../app/(portal)/admin/branches/page.tsx");
const actions = source("./actions.ts");

test("the admin layout guards every page under /admin for administrators only", () => {
  assert.match(layout, /requireRole\(\["ADMIN"\]\)/);
});

test("the branch page guards itself for administrators only, not relying on the layout", () => {
  assert.match(page, /requireRole\(\["ADMIN"\]\)/);
});

test("the branch page checks the guard before it reads any branch", () => {
  const guardAt = page.indexOf('requireRole(["ADMIN"])');
  const readAt = page.indexOf("await listBranches()");
  assert.ok(guardAt >= 0, "guard call not found");
  assert.ok(readAt >= 0, "branch read not found");
  assert.ok(guardAt < readAt, "branches are read before the guard runs");
});

test("the branch page is rendered per request, never cached for the next visitor", () => {
  assert.match(page, /export const dynamic = "force-dynamic"/);
});

test("every exported branch action checks the role as its first step", () => {
  const exported = [...actions.matchAll(/export async function (\w+)\(formData: FormData\)[^{]*\{\s*([^\n]+)/g)];
  assert.deepEqual(
    exported.map((match) => match[1]),
    ["createBranch", "renameBranch", "setBranchActive", "deleteBranch"],
  );
  for (const [, name, firstLine] of exported) {
    assert.match(firstLine.trim(), /^(const \w+ = )?await requireRole\(\["ADMIN"\]\);$/, `${name} does not check the role first`);
  }
});
