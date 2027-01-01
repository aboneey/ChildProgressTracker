// The wording of a progress report: the parts a specialist can edit, the first draft, and the checks on a save.
// The first draft is put together from the results by the rules below. No AI service is involved. It names goals
// but leaves figures out, because the report prints those from its source. No database imports.

import { z } from "zod";
import { monthLabel } from "@/server/plans/rules";
import type { ReportService, ReportSource } from "./source";

export const TEXT_MAX = { highlights: 2000, summary: 1500, nextFocus: 1500, homeActivities: 2000 } as const;

const textSchema = z.object({
  highlights: z.string(),
  services: z.array(z.object({ therapyId: z.string(), summary: z.string(), nextFocus: z.string() })),
  homeActivities: z.string(),
});

export type ReportText = z.infer<typeof textSchema>;

export function readText(stored: unknown): ReportText {
  return textSchema.parse(stored);
}

const NAMED = 3;

// "“A”, “B” and “C”", or "“A”, “B”, “C” and 2 more goals" for a long list.
function named(titles: readonly string[]): string {
  const shown = titles.slice(0, NAMED).map((title) => `“${title}”`);
  const more = titles.length - shown.length;
  const parts = more > 0 ? [...shown, `${more} more ${more === 1 ? "goal" : "goals"}`] : shown;
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function titlesWith(service: ReportService, status: ReportService["goals"][number]["status"]): string[] {
  return service.goals.filter((goal) => goal.status === status).map((goal) => goal.title);
}

function serviceSummary(service: ReportService, name: string): string {
  const achieved = titlesWith(service, "ACHIEVED");
  const moving = titlesWith(service, "IN_PROGRESS");
  const supported = titlesWith(service, "WITH_SUPPORT");
  return [
    achieved.length > 0 ? `${name} achieved ${named(achieved)}.` : "",
    moving.length > 0 ? `${name} is making progress with ${named(moving)}.` : "",
    supported.length > 0 ? `${name} is still working with support on ${named(supported)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export type NextGoals = ReadonlyMap<string, readonly string[]>;

// `nextGoals` holds the following month's goal titles by service, when that month already has a plan.
export function draftText(source: ReportSource, nextGoals: NextGoals): ReportText {
  const name = source.childName;
  const services = source.services.map((service) => service.name);
  const achieved = source.services.flatMap((service) => titlesWith(service, "ACHIEVED"));
  const moving = source.services.flatMap((service) => titlesWith(service, "IN_PROGRESS"));
  const where = services.length === 1 ? services[0] : `${services.length} services`;
  return {
    highlights: [
      `In ${monthLabel(source.month)}, ${name} worked on goals in ${where}.`,
      achieved.length > 0 ? `${name} achieved ${named(achieved)}.` : "",
      moving.length > 0 ? `${name} is making progress with ${named(moving)}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
    services: source.services.map((service) => {
      const next = nextGoals.get(service.therapyId) ?? [];
      return {
        therapyId: service.therapyId,
        summary: serviceSummary(service, name),
        nextFocus: next.length > 0 ? `We plan to work on ${named(next)}.` : "",
      };
    }),
    homeActivities: "",
  };
}

// What the PDF's typeface can print: Latin letters with accents, everyday punctuation, and the rupee sign.
const PRINTABLE = /[\n\u0020-\u007e\u00a0-\u024f\u2010-\u2027\u2030-\u203a\u20b9\u2212]/u;

export function unprintable(value: string): string[] {
  return [...new Set([...value].filter((character) => !PRINTABLE.test(character)))];
}

// Goal titles and names come from other screens and cannot be corrected here, so the PDF leaves out what it cannot
// print instead of showing empty boxes.
export function printable(value: string): string {
  return [...value.normalize("NFC")].filter((character) => PRINTABLE.test(character)).join("").replace(/ {2,}/g, " ").trim();
}

function clean(value: string): string {
  return value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ").trim();
}

// Checks submitted wording against the report it belongs to. The services must be the report's own, in order.
export function reviewText(submitted: unknown, source: ReportSource): { error: string; text: null } | { error: ""; text: ReportText } {
  const parsed = textSchema.safeParse(submitted);
  if (
    !parsed.success ||
    parsed.data.services.length !== source.services.length ||
    parsed.data.services.some((service, index) => service.therapyId !== source.services[index].therapyId)
  ) {
    return { error: "The report could not be read. Reload the page and try again.", text: null };
  }
  const text: ReportText = {
    highlights: clean(parsed.data.highlights),
    services: parsed.data.services.map((service) => ({
      therapyId: service.therapyId,
      summary: clean(service.summary),
      nextFocus: clean(service.nextFocus),
    })),
    homeActivities: clean(parsed.data.homeActivities),
  };
  const fields = [
    { label: "Monthly highlights", value: text.highlights, max: TEXT_MAX.highlights },
    ...text.services.flatMap((service, index) => [
      { label: `${source.services[index].name}: summary`, value: service.summary, max: TEXT_MAX.summary },
      { label: `${source.services[index].name}: next month`, value: service.nextFocus, max: TEXT_MAX.nextFocus },
    ]),
    { label: "Activities at home", value: text.homeActivities, max: TEXT_MAX.homeActivities },
  ];
  for (const { label, value, max } of fields) {
    if (value.length > max) {
      return { error: `${label}: use ${max} characters or fewer.`, text: null };
    }
    const bad = unprintable(value);
    if (bad.length > 0) {
      return { error: `${label}: the PDF cannot print ${bad.slice(0, 5).join(" ")}. Remove it and save again.`, text: null };
    }
  }
  return { error: "", text };
}
