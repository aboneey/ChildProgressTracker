import assert from "node:assert/strict";
import test from "node:test";
import { completedSteps, TAB_LABELS, visibleTabIds, workspaceTabs } from "./workspace.ts";

test("the tab names match the intake and settings mockups, with the fourth renamed Progress Reports", () => {
  assert.equal(TAB_LABELS.proforma, "1. Student Proforma (Intake)");
  assert.equal(TAB_LABELS.settings, "2. Profile & Therapy Settings");
  assert.equal(TAB_LABELS.plans, "3. Monthly Therapy Plans");
  assert.equal(TAB_LABELS.progress, "4. Progress Reports");
});

test("therapists see no tabs", () => {
  assert.deepEqual(workspaceTabs("STAFF", "c1", "proforma"), []);
});

test("a specialist sees all four steps", () => {
  assert.deepEqual(
    workspaceTabs("SPECIALIST", "c1", "plans").map((tab) => tab.id),
    ["proforma", "settings", "plans", "progress"],
  );
});

test("an administrator sees the first two steps and Progress Reports, but not the plan page", () => {
  assert.deepEqual(visibleTabIds("ADMIN"), ["proforma", "settings", "progress"]);
});

test("the settings step points at the settings section of the child's page", () => {
  const settings = workspaceTabs("ADMIN", "c 1", "proforma").find((tab) => tab.id === "settings");
  assert.equal(settings?.href, "/children/c%201/settings");
});

test("Progress Reports opens for the child's specialist, and has no link for an administrator", () => {
  const hrefFor = (role: "SPECIALIST" | "ADMIN") =>
    workspaceTabs(role, "c1", "proforma").find((tab) => tab.id === "progress")?.href;
  assert.equal(hrefFor("SPECIALIST"), "/children/c1/reports");
  assert.equal(hrefFor("ADMIN"), undefined);
});

test("exactly the tab that matches the current page is marked current", () => {
  const tabs = workspaceTabs("SPECIALIST", "c1", "plans");
  assert.deepEqual(
    tabs.filter((tab) => tab.current).map((tab) => tab.id),
    ["plans"],
  );
});

test("the proforma is done when complete, and the settings when every enrolled service has a therapist", () => {
  const withTherapist = { therapists: [{}] };
  const without = { therapists: [] };
  assert.deepEqual(completedSteps({ intakeStatus: "COMPLETE", therapies: [withTherapist] }), ["proforma", "settings"]);
  assert.deepEqual(completedSteps({ intakeStatus: "DRAFT", therapies: [withTherapist, without] }), []);
  assert.deepEqual(completedSteps({ intakeStatus: "COMPLETE", therapies: [] }), ["proforma"]);
  const tabs = workspaceTabs("SPECIALIST", "c1", "plans", ["proforma"]);
  assert.deepEqual(tabs.filter((tab) => tab.done).map((tab) => tab.id), ["proforma"]);
});
