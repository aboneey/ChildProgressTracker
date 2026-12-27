import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Structural checks for the student proforma screen. The names the screen posts must be the names the save
// action reads, and the sensitive values must be decrypted only where a manager can see them.

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const form = source("../../app/(portal)/children/intake-form.tsx");
const childPage = source("../../app/(portal)/children/[id]/page.tsx");
const newPage = source("../../app/(portal)/children/new/page.tsx");
const actions = source("./intake-actions.ts");

test("every field the save action reads is posted by the proforma screen", () => {
  const read = [...actions.matchAll(/formData\.getAll\("(\w+)"\)|text\(formData, "(\w+)"\)|formData\.get\("(\w+)"\)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
  assert.ok(read.length >= 17, `expected the save action to read the whole proforma, found ${read.length}`);
  for (const name of read) {
    assert.match(form, new RegExp(`name="${name}"`), `the screen does not post "${name}"`);
  }
});

test("the two buttons send the draft and complete modes the save action expects", () => {
  assert.match(form, /name="mode" value="draft"/);
  assert.match(form, /name="mode" value="complete"/);
});

test("the sensitive values are decrypted only on the child page, and only for people who manage the child", () => {
  assert.match(childPage, /const intake = canManageChildren\(user\.role\)/);
  const decrypt = childPage.indexOf("decryptField(child.contactNumber)");
  const gate = childPage.indexOf("const proformaInitial");
  assert.ok(gate >= 0 && decrypt > gate, "the decryption is not inside the manager-only branch");
  assert.doesNotMatch(newPage, /decryptField/, "a new admission has nothing to decrypt");
});

test("a new admission uses the proforma screen, not the old combined form", () => {
  assert.match(newPage, /<IntakeForm/);
  assert.doesNotMatch(newPage, /ChildForm/);
});

test("the summary line is read from the form's values and never says a UDID is verified", () => {
  assert.match(form, /intakeSummary\(\{/);
  assert.match(form, /onChange=\{\(event\) => setSummary\(summaryOf\(new FormData\(event\.currentTarget\)/);
  assert.match(form, /className="intake-summary"/);
  assert.doesNotMatch(form, /verified/i);
});

test("the sensitive values are not shown in the child's facts panel", () => {
  const facts = childPage.slice(childPage.indexOf("<dl className=\"facts panel\">"), childPage.indexOf("</dl>"));
  assert.doesNotMatch(facts, /udid|contact|address/i);
});
