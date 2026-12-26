import assert from "node:assert/strict";
import test from "node:test";
import { canManageChildren, canViewChild, specialistForSave } from "./access.ts";

const child = { specialistId: "specialist", therapistIds: ["therapist"] };

test("only an assigned person or an administrator can see a child", () => {
  assert.equal(canViewChild("ADMIN", "admin", child), true);
  assert.equal(canViewChild("SPECIALIST", "specialist", child), true);
  assert.equal(canViewChild("SPECIALIST", "other", child), false);
  assert.equal(canViewChild("STAFF", "therapist", child), true);
  assert.equal(canViewChild("STAFF", "other", child), false);
});

test("administrators and child specialists can enrol and edit children; therapists cannot", () => {
  assert.equal(canManageChildren("ADMIN"), true);
  assert.equal(canManageChildren("SPECIALIST"), true);
  assert.equal(canManageChildren("STAFF"), false);
});

test("a specialist who enrols a child becomes its specialist, whatever was submitted", () => {
  assert.equal(specialistForSave("SPECIALIST", "me", null, "someone-else"), "me");
});

test("a specialist editing their own child keeps them as its specialist, even if another is submitted", () => {
  assert.equal(specialistForSave("SPECIALIST", "me", "me", "someone-else"), "me");
});

test("an administrator chooses the child specialist freely", () => {
  assert.equal(specialistForSave("ADMIN", "admin", "old", "new"), "new");
  assert.equal(specialistForSave("ADMIN", "admin", null, "new"), "new");
});
