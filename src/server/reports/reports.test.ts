import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { DEFAULT_PROGRESS_THRESHOLDS } from "../plans/progress.ts";
import { renderReportPdf } from "./pdf.ts";
import { newRevision } from "./revision.ts";
import { buildSource, readSource, summaryLine } from "./source.ts";
import { draftText, printable, readText, reviewText, TEXT_MAX, unprintable } from "./text.ts";

const goal = (title: string, percent: number | null, baseline = 0) => ({ title, percent, baseline });

const source = buildSource(
  {
    month: "2026-12-01",
    childName: "Test Child",
    admissionNo: "ECDC-2026-001",
    age: "4 years",
    branch: "Attapur",
    specialist: "Spec",
    services: [
      { therapyId: "sp", name: "Speech therapy", goals: [goal("Two words", 100), goal("Naming", 60, 20), goal("Greeting", 0, 30), goal("Turn taking", null)] },
      { therapyId: "ot", name: "Occupational therapy", goals: [goal("Grasp", 40)] },
      { therapyId: "none", name: "ADL training", goals: [] },
    ],
  },
  DEFAULT_PROGRESS_THRESHOLDS,
);

test("the source holds each result with its status, and leaves out a service with no goals", () => {
  assert.deepEqual(source.services.map((service) => service.name), ["Speech therapy", "Occupational therapy"]);
  assert.deepEqual(source.services[0].goals.map((entry) => entry.status), ["ACHIEVED", "IN_PROGRESS", "WITH_SUPPORT", null]);
  // 100, 60, 0 and 40: the goal that was not reported is left out, and the reported 0% counts.
  assert.deepEqual(source.summary, { reported: 4, total: 5, average: 50, achieved: 1 });
  assert.deepEqual(readSource(JSON.parse(JSON.stringify(source))), source);
});

test("a summary says when goals were not reported", () => {
  assert.equal(summaryLine(source.summary), "Average 50% · 1 of 5 goals achieved · 1 not reported");
  assert.equal(summaryLine({ reported: 0, total: 1, average: null, achieved: 0 }), "No progress reported · 0 of 1 goal achieved · 1 not reported");
});

test("the first draft names goals by result and never states a percent", () => {
  const text = draftText(source, new Map([["sp", ["Naming", "Three words"]]]));
  assert.equal(
    text.highlights,
    "In December 2026, Test Child worked on goals in 2 services. Test Child achieved “Two words”. Test Child is making progress with “Naming”.",
  );
  assert.equal(
    text.services[0].summary,
    "Test Child achieved “Two words”. Test Child is making progress with “Naming”. Test Child is still working with support on “Greeting”.",
  );
  assert.equal(text.services[0].nextFocus, "We plan to work on “Naming” and “Three words”.");
  assert.equal(text.services[1].nextFocus, "", "no plan for the next month means nothing is claimed about it");
  assert.equal(text.homeActivities, "", "activities are the specialist's to write");
  assert.doesNotMatch(JSON.stringify(text), /%/);
});

test("a long list of goals is shortened, so the first draft always fits", () => {
  const long = Array.from({ length: 40 }, (_, index) => goal(`${index} ${"x".repeat(190)}`, index < 20 ? 100 : 60));
  const big = buildSource({ ...source, services: [{ therapyId: "a", name: "A", goals: long }] }, DEFAULT_PROGRESS_THRESHOLDS);
  const text = draftText(big, new Map([["a", long.map((entry) => entry.title)]]));
  assert.match(text.services[0].summary, /and 17 more goals\./);
  assert.equal(reviewText(text, big).error, "");
});

test("a save must carry the report's own services, in order", () => {
  const text = draftText(source, new Map());
  assert.equal(reviewText(text, source).error, "");
  assert.match(reviewText({ ...text, services: text.services.slice(1) }, source).error, /could not be read/);
  assert.match(reviewText({ ...text, services: [...text.services].reverse() }, source).error, /could not be read/);
  assert.match(reviewText(null, source).error, /could not be read/);
});

test("a save refuses wording that is too long or that the PDF cannot print, and names the field", () => {
  const text = draftText(source, new Map());
  assert.match(reviewText({ ...text, highlights: "x".repeat(TEXT_MAX.highlights + 1) }, source).error, /^Monthly highlights: use 2000/);
  const services = text.services.map((service) => ({ ...service, nextFocus: "Great 🎉" }));
  assert.match(reviewText({ ...text, services }, source).error, /^Speech therapy: next month: the PDF cannot print 🎉/);
  const tidy = reviewText({ ...text, homeActivities: "  One\r\nTwo\tthree  " }, source);
  assert.equal(tidy.text?.homeActivities, "One\nTwo three");
  assert.deepEqual(readText(JSON.parse(JSON.stringify(tidy.text))), tidy.text);
});

test("every character the rules allow is in both typefaces", () => {
  const require = createRequire(import.meta.url);
  const fontkit = createRequire(require.resolve("pdfkit"))("fontkit") as {
    openSync(path: string): { hasGlyphForCodePoint(code: number): boolean };
  };
  for (const file of ["NotoSans-Regular.ttf", "NotoSans-Bold.ttf"]) {
    const font = fontkit.openSync(new URL(`../../../assets/fonts/${file}`, import.meta.url).pathname);
    const missing: string[] = [];
    for (let code = 0x20; code < 0x3000; code += 1) {
      if (unprintable(String.fromCodePoint(code)).length === 0 && !font.hasGlyphForCodePoint(code)) {
        missing.push(code.toString(16));
      }
    }
    assert.deepEqual(missing, [], file);
  }
});

test("names and goal titles drop what cannot be printed", () => {
  assert.equal(printable("Says “hi” 👋 to José"), "Says “hi” to José");
});

const pages = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type \/Page\b(?!s)/g)?.length;

test("the PDF is one page for a short report and grows for a long one", async () => {
  const text = draftText(source, new Map());
  const short = await renderReportPdf(source, text, { version: 1, approvedOn: "2 Jan 2027" });
  assert.equal(short.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pages(short), 1);
  const goals = Array.from({ length: 60 }, (_, index) => goal(`Goal ${index} ${"word ".repeat(20)}`, 50));
  const big = buildSource({ ...source, services: [{ therapyId: "a", name: "A", goals }] }, DEFAULT_PROGRESS_THRESHOLDS);
  const long = await renderReportPdf(big, draftText(big, new Map()), { version: 2, approvedOn: "2 Jan 2027" });
  assert.ok((pages(long) ?? 0) > 2);
});

test("revisions differ and have the form a save accepts", () => {
  const made = Array.from({ length: 200 }, newRevision);
  assert.equal(new Set(made).size, 200);
  assert.ok(made.every((revision) => /^[a-z0-9]{8,40}$/.test(revision)));
});

// Structural checks: who reaches the report, and what can reach a parent.
function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}
const actions = read("./actions.ts");
const route = read("../../app/(portal)/children/[id]/reports/[month]/pdf/route.ts");
const page = read("../../app/(portal)/children/[id]/reports/[month]/page.tsx");
const index = read("../../app/(portal)/children/[id]/reports/page.tsx");

test("the report pages, the PDF and every write admit only a specialist, before anything is read", () => {
  for (const [name, text] of Object.entries({ page, index, route })) {
    const guard = text.indexOf('await requireRole(["SPECIALIST"])');
    const reads = ["visibleChild(user", "prisma.progressReport.find"].map((call) => text.indexOf(call)).filter((at) => at >= 0);
    assert.ok(guard >= 0 && reads.length > 0 && reads.every((at) => at > guard), name);
    assert.match(text, /export const dynamic = "force-dynamic"/, name);
  }
  assert.equal(actions.match(/await requireRole\(\["SPECIALIST"\]\)/g)?.length, 3);
  for (const name of ["createReport", "restartReport", "correctReport"]) {
    assert.match(actions, new RegExp(`export async function ${name}\\(formData: FormData\\): Promise<void> \\{\\s*await changeReport\\(`));
  }
});

test("the PDF is made only for an approved report of the specialist's own child, is not cached, and is recorded", () => {
  assert.match(route, /status: "APPROVED"/);
  assert.match(route, /child: \{ specialistId: user\.id \}/);
  assert.match(route, /"no-store, private"/);
  assert.match(route, /action: "report\.export"/);
  assert.doesNotMatch(read("./pdf.ts"), /progressNote|\.notes/);
});

test("every report write is audited in its transaction", () => {
  assert.equal(actions.match(/await writeAudit\(tx, \{/g)?.length, 5);
  assert.doesNotMatch(actions, /await prisma\.progressReport\.(create|update|updateMany|delete|deleteMany)\(/);
});
