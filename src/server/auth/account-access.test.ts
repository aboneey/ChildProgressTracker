import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check for the accounts screen: the page and every account action must check
// for an administrator before they read or change anything. The guard's behaviour is
// tested with the other administrator screens; these tests keep the accounts wired to it.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const actions = source("./actions.ts");
const page = source("../../app/(portal)/admin/users/page.tsx");

test("the accounts page checks for an administrator before it reads any account", () => {
  const guard = page.indexOf("requireRole([\"ADMIN\"])");
  const read = page.indexOf("prisma.user.findMany");
  assert.ok(guard >= 0, "guard call not found");
  assert.ok(read >= 0, "account read not found");
  assert.ok(guard < read, "accounts are read before the guard runs");
});

test("the accounts page is rendered per request, never cached", () => {
  assert.match(page, /export const dynamic = "force-dynamic"/);
});

test("every account action checks for an administrator as its first step", () => {
  const exported = [
    ...actions.matchAll(/export async function (\w+)\(formData: FormData\): Promise<void> \{\s*([^\n]+)/g),
  ];
  assert.deepEqual(
    exported.map((match) => match[1]),
    ["createAccount", "setAccountActive", "setAccountRole", "setTemporaryPassword"],
  );
  for (const [, name, firstLine] of exported) {
    assert.match(firstLine, /requireRole\(\["ADMIN"\]\)/, `${name} does not check the role first`);
  }
});

test("the account actions take their rules from the shared module, not their own copy", () => {
  assert.match(actions, /from "\.\/account-rules"/);
  assert.match(actions, /reviewDeactivation\(/);
  assert.match(actions, /reviewRoleChange\(/);
  assert.doesNotMatch(actions, /keepAnActiveAdmin/);
});
