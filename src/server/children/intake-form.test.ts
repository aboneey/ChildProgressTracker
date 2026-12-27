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

test("every field the save action reads is posted by the proforma screen, except the admission number, which is generated", () => {
  const read = [...actions.matchAll(/formData\.getAll\("(\w+)"\)|text\(formData, "(\w+)"\)|formData\.get\("(\w+)"\)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
  assert.ok(read.length >= 17, `expected the save action to read the whole proforma, found ${read.length}`);
  for (const name of read.filter((field) => field !== "code")) {
    assert.match(form, new RegExp(`name="${name}"`), `the screen does not post "${name}"`);
  }
});

test("the admission number is not typed on the form: it is generated or read from the record", () => {
  assert.doesNotMatch(form, /name="code"/);
  assert.match(actions, /draft\.code = row\?\.code \?\? "";/);
  assert.match(actions, /draft\.code = await generatedAdmissionCode\(/);
});

test("the admission number and date of admission share one line, as in the mockup", () => {
  assert.match(form, /className="form-row"[\s\S]*Admission no\.[\s\S]*name="enrolledOn"/);
});

test("the date of birth and the calculated age share one line, and the age cannot be typed into", () => {
  assert.match(form, /className="form-row"[\s\S]*name="dateOfBirth"[\s\S]*className="readonly-value"/);
  assert.doesNotMatch(form, /name="age"/, "the age is calculated and must not be posted");
});

test("the contact number and the UDID share one line, with their hints as placeholders so the boxes stay level", () => {
  assert.match(form, /className="form-row"[\s\S]*name="contactNumber"[\s\S]*name="udidNumber"/);
  assert.match(form, /name="contactNumber"[\s\S]*?placeholder="10 digits"/);
});

test("the enrolled services are laid out in two columns, as in the mockup", () => {
  assert.match(form, /className="chip-grid"[\s\S]*name="enrolledTherapy"/);
});

test("each Others / specify text box is shown only when its choice is ticked", () => {
  assert.match(form, /\{diagnosisOther \? \(/);
  assert.match(form, /\{serviceOther \? \(/);
  assert.match(form, /name="otherService"[\s\S]*?value="yes"/);
  assert.match(form, /trailing=\{/);
});

test("a complete save goes on to Profile & Therapy Settings, and a draft save stays on the proforma", () => {
  assert.match(actions, /if \(mode === "complete"\) \{\s*redirect\(`\/children\/\$\{childId\}\/settings\?notice=/);
  assert.match(actions, /redirect\(`\/children\/\$\{childId\}\?notice=\$\{encodeURIComponent\("Proforma draft saved\."\)\}`\);/);
  assert.match(source("../../app/(portal)/children/[id]/settings/page.tsx"), /"Proforma complete\."/);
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
  assert.match(form, /onChange=\{\(event\) => \{[\s\S]*?setSummary\(summaryOf\(form, branchNames\)\);/);
  assert.match(form, /className="intake-summary"/);
  assert.doesNotMatch(form, /verified/i);
});

test("the child's page shows the proforma only, without the old facts panel above it", () => {
  assert.doesNotMatch(childPage, /facts panel/);
  assert.match(childPage, /<IntakeForm/);
});
