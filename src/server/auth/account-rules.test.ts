import assert from "node:assert/strict";
import test from "node:test";
import {
  CANNOT_DEACTIVATE_SELF,
  KEEP_AN_ADMIN,
  OWN_ACCOUNT,
  OWN_PASSWORD,
  accountRowState,
  isLastActiveAdmin,
  reviewDeactivation,
  reviewRoleChange,
  type AccountSummary,
} from "./account-rules.ts";

const admin: AccountSummary = { id: "admin", role: "ADMIN", active: true };
const otherAdmin: AccountSummary = { id: "admin2", role: "ADMIN", active: true };
const retiredAdmin: AccountSummary = { id: "old-admin", role: "ADMIN", active: false };
const therapist: AccountSummary = { id: "staff", role: "STAFF", active: true };
const specialist: AccountSummary = { id: "spec", role: "SPECIALIST", active: true };
const inactiveTherapist: AccountSummary = { id: "left", role: "STAFF", active: false };

test("only an active administrator can be the last one", () => {
  assert.equal(isLastActiveAdmin(admin, [admin]), true);
  assert.equal(isLastActiveAdmin(admin, [admin, otherAdmin]), false);
  assert.equal(isLastActiveAdmin(retiredAdmin, [admin, retiredAdmin]), false);
  assert.equal(isLastActiveAdmin(therapist, [admin, therapist]), false);
});

test("the last active administrator cannot be deactivated by someone else", () => {
  assert.equal(reviewDeactivation(admin, [admin, retiredAdmin], "someone-else"), KEEP_AN_ADMIN);
});

test("an administrator can be deactivated when another active administrator exists", () => {
  assert.equal(reviewDeactivation(admin, [admin, otherAdmin], "someone-else"), "");
});

test("nobody can deactivate their own account, even when others remain", () => {
  assert.equal(reviewDeactivation(admin, [admin, otherAdmin], admin.id), CANNOT_DEACTIVATE_SELF);
});

test("therapists and specialists can be deactivated freely", () => {
  assert.equal(reviewDeactivation(therapist, [admin, therapist], admin.id), "");
  assert.equal(reviewDeactivation(specialist, [admin, specialist], admin.id), "");
});

test("deactivating an account that is already off is not refused as a last-admin case", () => {
  assert.equal(reviewDeactivation(retiredAdmin, [admin, retiredAdmin], admin.id), "");
});

test("the last active administrator cannot be given another role", () => {
  assert.equal(reviewRoleChange(admin, [admin], "STAFF"), KEEP_AN_ADMIN);
  assert.equal(reviewRoleChange(admin, [admin], "SPECIALIST"), KEEP_AN_ADMIN);
});

test("the last active administrator can keep the administrator role", () => {
  assert.equal(reviewRoleChange(admin, [admin], "ADMIN"), "");
});

test("an administrator can change role when another active administrator exists", () => {
  assert.equal(reviewRoleChange(admin, [admin, otherAdmin], "STAFF"), "");
});

test("a non-administrator can take any role", () => {
  assert.equal(reviewRoleChange(therapist, [admin, therapist], "SPECIALIST"), "");
  assert.equal(reviewRoleChange(therapist, [admin, therapist], "ADMIN"), "");
});

test("an inactive account's role can change even if it was the only administrator", () => {
  assert.equal(reviewRoleChange(retiredAdmin, [retiredAdmin, admin], "STAFF"), "");
});

test("on your own row the edit, deactivate and password buttons are all off, with reasons", () => {
  const state = accountRowState(admin, [admin, otherAdmin], admin.id);
  assert.equal(state.canEdit, false);
  assert.equal(state.editReason, OWN_ACCOUNT);
  assert.equal(state.canToggle, false);
  assert.equal(state.toggleReason, OWN_ACCOUNT);
  assert.equal(state.canResetPassword, false);
  assert.equal(state.resetReason, OWN_PASSWORD);
});

test("the last active administrator's row cannot be edited or deactivated, and says why", () => {
  const state = accountRowState(admin, [admin, retiredAdmin], "someone-else");
  assert.equal(state.canEdit, false);
  assert.equal(state.editReason, KEEP_AN_ADMIN);
  assert.equal(state.canToggle, false);
  assert.equal(state.toggleReason, KEEP_AN_ADMIN);
  assert.equal(state.canResetPassword, true);
});

test("an ordinary active therapist's row has every button available", () => {
  const state = accountRowState(therapist, [admin, therapist], admin.id);
  assert.equal(state.canEdit, true);
  assert.equal(state.canToggle, true);
  assert.equal(state.toggleLabel, "Deactivate");
  assert.equal(state.canResetPassword, true);
});

test("a deactivated account offers Activate, which is always allowed", () => {
  const state = accountRowState(inactiveTherapist, [admin, inactiveTherapist], admin.id);
  assert.equal(state.toggleLabel, "Activate");
  assert.equal(state.canToggle, true);
  assert.equal(state.canEdit, true);
});
