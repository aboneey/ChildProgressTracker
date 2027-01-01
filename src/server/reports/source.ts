// What a progress report states as fact: the names and the goal results of one locked month. It is copied into the
// report when the report is created, and the figures on the page and in the PDF always come from it. The wording
// (text.ts) is kept apart, so editing a report can never change a result. No database imports.

import { z } from "zod";
import { goalStatusFor, planProgress, type ProgressThresholds } from "@/server/plans/progress";

const summarySchema = z.object({
  reported: z.number().int(),
  total: z.number().int(),
  average: z.number().int().nullable(),
  achieved: z.number().int(),
});

const sourceSchema = z.object({
  month: z.string(),
  childName: z.string(),
  admissionNo: z.string(),
  age: z.string(),
  branch: z.string(),
  specialist: z.string(),
  summary: summarySchema,
  services: z.array(
    z.object({
      therapyId: z.string(),
      name: z.string(),
      summary: summarySchema,
      goals: z.array(
        z.object({
          title: z.string(),
          baseline: z.number().int(),
          percent: z.number().int().nullable(),
          status: z.enum(["ACHIEVED", "IN_PROGRESS", "WITH_SUPPORT"]).nullable(),
        }),
      ),
    }),
  ),
});

export type ReportSource = z.infer<typeof sourceSchema>;
export type ReportService = ReportSource["services"][number];

export function readSource(stored: unknown): ReportSource {
  return sourceSchema.parse(stored);
}

export type LockedMonth = Omit<ReportSource, "summary" | "services"> & {
  services: {
    therapyId: string;
    name: string;
    goals: { title: string; baseline: number; percent: number | null }[];
  }[];
};

// A service with no goals that month has nothing to report, so it is left out.
export function buildSource(locked: LockedMonth, thresholds: ProgressThresholds): ReportSource {
  const services = locked.services.filter((service) => service.goals.length > 0);
  return {
    ...locked,
    summary: planProgress(services.flatMap((service) => service.goals), thresholds),
    services: services.map((service) => ({
      ...service,
      summary: planProgress(service.goals, thresholds),
      goals: service.goals.map((goal) => ({ ...goal, status: goalStatusFor(goal.percent, thresholds) })),
    })),
  };
}

// "Average 60% · 1 of 3 goals achieved · 1 not reported"
export function summaryLine(summary: ReportSource["summary"]): string {
  const missing = summary.total - summary.reported;
  return [
    summary.average === null ? "No progress reported" : `Average ${summary.average}%`,
    `${summary.achieved} of ${summary.total} ${summary.total === 1 ? "goal" : "goals"} achieved`,
    ...(missing > 0 ? [`${missing} not reported`] : []),
  ].join(" · ");
}
