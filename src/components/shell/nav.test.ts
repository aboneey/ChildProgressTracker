import assert from "node:assert/strict";
import test from "node:test";
import { NAV_BY_ROLE } from "./nav.ts";

const all = Object.values(NAV_BY_ROLE).flat();

test("the specialist's menu has no Review item, and nothing in the app links to the removed page", () => {
  assert.deepEqual(
    NAV_BY_ROLE.SPECIALIST.map((item) => item.label),
    ["Children Directory", "Monthly Reports"],
  );
  assert.equal(all.some((item) => item.href === "/review"), false);
});

test("the specialist's menu uses the mockup's names", () => {
  assert.equal(NAV_BY_ROLE.SPECIALIST[0].href, "/children");
  assert.equal(NAV_BY_ROLE.SPECIALIST[0].label, "Children Directory");
});

test("the administrator keeps the admin screens under the admin menu", () => {
  const hrefs = NAV_BY_ROLE.ADMIN.map((item) => item.href);
  for (const href of ["/admin/branches", "/admin/diagnoses", "/admin/therapies", "/admin/users"]) {
    assert.ok(hrefs.includes(href), `admin menu is missing ${href}`);
  }
  assert.equal(NAV_BY_ROLE.ADMIN[0].label, "Children Directory");
});

test("Monthly Reports is greyed out for every role until it is built", () => {
  for (const role of ["ADMIN", "SPECIALIST"] as const) {
    const item = NAV_BY_ROLE[role].find((candidate) => candidate.label === "Monthly Reports");
    assert.ok(item, `${role} has no Monthly Reports item`);
    assert.equal(item.later, true, role);
  }
});

test("a therapist sees their own children and observations, not the directory or reports", () => {
  assert.deepEqual(
    NAV_BY_ROLE.STAFF.map((item) => item.label),
    ["My children", "Observations"],
  );
});

test("every role has a children link, so the directory is always one click away", () => {
  for (const role of Object.keys(NAV_BY_ROLE) as (keyof typeof NAV_BY_ROLE)[]) {
    assert.ok(NAV_BY_ROLE[role].some((item) => item.href === "/children"), role);
  }
});
