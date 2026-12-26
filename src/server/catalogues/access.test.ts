import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural check: each administrator list must be guarded for administrators only,
// before it reads any data. The guard's own behaviour is tested with the branches
// screen; these tests make sure the new screens and actions are wired to it.
// Page components are .tsx, which Node's test runner cannot load, so they are read as text.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const lists = [
  {
    name: "diagnoses",
    page: "../../app/(portal)/admin/diagnoses/page.tsx",
    actions: "../diagnoses/actions.ts",
    listCall: "await listDiagnoses()",
  },
  {
    name: "therapies",
    page: "../../app/(portal)/admin/therapies/page.tsx",
    actions: "../therapies/actions.ts",
    listCall: "await listTherapies()",
  },
];

for (const list of lists) {
  test(`the ${list.name} page checks for an administrator before it reads the list`, () => {
    const page = source(list.page);
    const guard = page.indexOf('requireRole(["ADMIN"])');
    const read = page.indexOf(list.listCall);
    assert.ok(guard >= 0, "guard call not found");
    assert.ok(read >= 0, "list read not found");
    assert.ok(guard < read, "the list is read before the guard runs");
  });

  test(`the ${list.name} page is rendered per request, never cached`, () => {
    assert.match(source(list.page), /export const dynamic = "force-dynamic"/);
  });

  test(`every exported ${list.name} action checks for an administrator as its first step`, () => {
    const actions = source(list.actions);
    const exported = [
      ...actions.matchAll(/export async function (\w+)\(formData: FormData\): Promise<void> \{\s*([^\n]+)/g),
    ];
    assert.ok(exported.length >= 4, `expected create, update, activate and delete, found ${exported.length}`);
    for (const [, name, firstLine] of exported) {
      assert.match(firstLine.trim(), /^(const \w+ = )?await requireRole\(\["ADMIN"\]\);$/, `${name} does not check the role first`);
    }
  });
}

test("the admin navigation and dashboard link to all three lists", () => {
  const shell = source("../../components/shell/nav.ts");
  const dashboard = source("../../app/(portal)/page.tsx");
  for (const href of ["/admin/branches", "/admin/diagnoses", "/admin/therapies"]) {
    assert.ok(shell.includes(`href: "${href}"`), `navigation missing ${href}`);
    assert.ok(dashboard.includes(`href="${href}"`), `dashboard missing ${href}`);
  }
});
