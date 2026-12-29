// What an AI service is asked, and what is accepted back. This file decides everything that leaves the app, so the
// rules can be tested without calling anyone.
//
// Nothing that identifies a child is sent: no name, date of birth, age, admission number, parent, branch, staff name
// or month. The child is [CHILD]. A goal from the centre's catalogue is sent by its title. A goal somebody typed for
// this child could contain anything, so its wording stays here and only a placeholder such as [G2] is sent; the title
// is put back into the answer. Specialist notes are free text and are never sent, not even as a placeholder.

import { z } from "zod";
import type { ReportSource } from "./source";
import { printable, reviewText, TEXT_MAX, type ReportText } from "./text";

export type AiContext = {
  /** For each service, whether each of its goals (in source order) was typed for this child. */
  typed: ReadonlyMap<string, readonly boolean[]>;
  /** The following month's goals by service, when that month has a plan. */
  next: ReadonlyMap<string, readonly { title: string; typed: boolean }[]>;
  /** Names and numbers of the child and family. A catalogue title that contains one is withheld too. */
  identifiers: readonly string[];
};

export const AI_SYSTEM = `You write the monthly progress report that a child development centre gives to a child's parents. A specialist checks and edits your draft before parents see it.

You get the month's results as JSON. Each service lists its goals with a result:
- "Achieved": the child reached the goal.
- "In Progress": the child is getting there.
- "With Support": the child still needs help with it.
- "Not reported": nobody recorded a result. Do not say how it went, and do not guess why.
"started" and "reached" are percents for your understanding only. "nextMonth" lists the goals planned for next month.

Placeholders:
- Write [CHILD] wherever the child's name belongs. You do not know the child's name, age or gender, so use [CHILD] or "they", never "he" or "she".
- A goal shown only as a placeholder such as [G2] has wording you cannot see. Refer to it by writing the placeholder exactly, and say nothing about what it involves.
- Use no other square brackets.

What to write:
- highlights: 2 to 4 sentences on the month as a whole.
- services: one entry per service, with the same "ref". "summary" is 1 to 3 sentences on how the goals went. "nextFocus" is 1 or 2 sentences on next month's goals, or an empty string when "nextMonth" is empty.
- homeActivities: 2 to 4 short activities, one or two sentences each, that a parent can do at home to practise this month's catalogue goals. Use everyday play and household objects, always with an adult present. Suggest nothing involving food textures, swallowing, stretching or moving the child's limbs, equipment, medicine or diet.

How to write:
- Plain, warm English for a parent with no clinical training. Describe a goal in everyday words when its title is technical.
- Be honest. When little moved, say what is being worked on without dressing it up.
- State only what the results show. Do not describe behaviour, moods, sessions or reasons that are not in them.
- Give no percents or scores. The report prints those itself.
- Name no diagnosis or condition, make no prediction, compare the child with nobody, and give no medical advice.
- Plain text only: no headings, lists, emoji or markdown.`;

const string = { type: "string" } as const;
export const AI_SCHEMA = {
  type: "object",
  properties: {
    highlights: string,
    services: {
      type: "array",
      items: {
        type: "object",
        properties: { ref: string, summary: string, nextFocus: string },
        required: ["ref", "summary", "nextFocus"],
        additionalProperties: false,
      },
    },
    homeActivities: { type: "array", items: string },
  },
  required: ["highlights", "services", "homeActivities"],
  additionalProperties: false,
} as const;

const answerSchema = z.object({
  highlights: z.string().min(1),
  services: z.array(z.object({ ref: z.string(), summary: z.string(), nextFocus: z.string() })),
  homeActivities: z.array(z.string()),
});

const RESULT = { ACHIEVED: "Achieved", IN_PROGRESS: "In Progress", WITH_SUPPORT: "With Support" } as const;

function wordsOf(value: string): string[] {
  return value.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

// Whether the text has a word of at least two letters from any identifier, such as one part of the child's name.
function mentions(text: string, identifiers: readonly string[]): boolean {
  const known = new Set(identifiers.flatMap(wordsOf).filter((word) => word.length > 1));
  return wordsOf(text).some((word) => known.has(word));
}

export type AiRequest = {
  /** The whole message sent, as JSON. */
  message: string;
  /** Placeholder to title, for the wording that was kept back. */
  withheld: ReadonlyMap<string, string>;
};

export function buildAiRequest(source: ReportSource, context: AiContext): AiRequest {
  const withheld = new Map<string, string>();
  const placeholders = new Map<string, string>();
  const goalText = (title: string, typed: boolean): string => {
    if (!typed && !mentions(title, context.identifiers)) {
      return title;
    }
    // The same goal this month and next keeps one placeholder.
    const placeholder = placeholders.get(title) ?? `[G${placeholders.size + 1}]`;
    placeholders.set(title, placeholder);
    withheld.set(placeholder, title);
    return placeholder;
  };
  const services = source.services.map((service, index) => ({
    ref: `S${index + 1}`,
    service: mentions(service.name, context.identifiers) ? "Therapy" : service.name,
    goals: service.goals.map((goal, at) => ({
      // A goal whose origin is unknown is treated as typed.
      goal: goalText(goal.title, context.typed.get(service.therapyId)?.[at] ?? true),
      result: goal.status === null ? "Not reported" : RESULT[goal.status],
      ...(goal.percent === null ? {} : { started: goal.baseline, reached: goal.percent }),
    })),
    nextMonth: (context.next.get(service.therapyId) ?? []).map((goal) => goalText(goal.title, goal.typed)),
  }));
  return { message: JSON.stringify({ services }), withheld };
}

// Turns an answer into report wording, or says why it cannot be used. `problem` is for the server's log and never
// repeats the answer.
export function readAiAnswer(
  raw: string,
  source: ReportSource,
  withheld: AiRequest["withheld"],
): { problem: string; text: null } | { problem: ""; text: ReportText } {
  const refuse = (problem: string) => ({ problem, text: null });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return refuse("not JSON");
  }
  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) {
    return refuse("wrong shape");
  }
  const answer = parsed.data;
  const byRef = new Map(answer.services.map((service) => [service.ref, service]));
  if (answer.services.length !== source.services.length || source.services.some((_, index) => !byRef.has(`S${index + 1}`))) {
    return refuse("services do not match");
  }
  const everything = JSON.stringify(answer);
  // The report prints the figures itself, so a figure in the wording could contradict it.
  if (/\d\s*(%|per\s?cent)/i.test(everything)) {
    return refuse("states a percent");
  }
  const inText = [answer.highlights, ...answer.homeActivities, ...answer.services.flatMap((s) => [s.summary, s.nextFocus])];
  const used = inText.flatMap((value) => value.match(/\[[^\]]*\]/g) ?? []);
  if (used.some((mark) => mark !== "[CHILD]" && !withheld.has(mark))) {
    return refuse("unknown placeholder");
  }
  const restore = (value: string) =>
    printable(value.replace(/\[[^\]]*\]/g, (mark) => (mark === "[CHILD]" ? source.childName : `“${withheld.get(mark)}”`)));
  const activities = answer.homeActivities.map(restore).filter(Boolean);
  const review = reviewText(
    {
      highlights: restore(answer.highlights),
      services: source.services.map((service, index) => {
        const written = byRef.get(`S${index + 1}`);
        return {
          therapyId: service.therapyId,
          summary: restore(written?.summary ?? ""),
          nextFocus: restore(written?.nextFocus ?? ""),
        };
      }),
      homeActivities: activities.map((activity, index) => `${index + 1}. ${activity}`).join("\n"),
    },
    source,
  );
  if (review.text === null) {
    return refuse(`does not fit the report (limits ${Object.values(TEXT_MAX).join("/")})`);
  }
  return review.text.highlights === "" ? refuse("no highlights") : { problem: "", text: review.text };
}
