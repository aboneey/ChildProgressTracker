"use server";

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { writeAudit } from "@/server/audit/log";
import { requireRole } from "@/server/auth/guards";
import { finishWrite, formText, SERIALIZABLE, type WriteResult } from "@/server/catalogues/flow";
import { savedTimeLabel } from "@/server/plans/progress";
import { writeAiDraft } from "./ai";
import { loadLockedPlan } from "./data";
import { newRevision } from "./revision";
import { readSource } from "./source";
import { draftText, reviewText } from "./text";

// Writing a month's progress report. Only the child's own specialist can, and only for a locked month. An approved
// report is never changed: a correction is a new version, and the approved one stays available.

const NOT_FOUND = "That month was not found, or it is not locked yet.";
const APPROVED = "This report is already approved. Reload the page to see it.";
const CHANGED = "This report was changed on another page. Copy your wording, reload the page, and add it again.";

function reportPath(childId: string, month: string): string {
  return `/children/${childId}/reports/${month}`;
}

type LatestReport = Prisma.ProgressReportGetPayload<object> | null;

// Runs one change on a locked month's latest report, then returns to that month.
async function changeReport(
  formData: FormData,
  change: (
    tx: Prisma.TransactionClient,
    plan: NonNullable<Awaited<ReturnType<typeof loadLockedPlan>>>,
    latest: LatestReport,
    userId: string,
  ) => Promise<WriteResult>,
): Promise<never> {
  const user = await requireRole(["SPECIALIST"]);
  const planId = formText(formData, "planId");
  let destination = "/children";
  return finishWrite(
    () => destination,
    () =>
      prisma.$transaction(async (tx) => {
        const plan = await loadLockedPlan(tx, { specialistId: user.id, planId });
        if (!plan) {
          return { error: NOT_FOUND };
        }
        destination = reportPath(plan.childId, plan.month);
        const latest = await tx.progressReport.findFirst({ where: { planId: plan.id }, orderBy: { version: "desc" } });
        return change(tx, plan, latest, user.id);
      }, SERIALIZABLE),
    "The report was started at the same time on another page. It is shown below.",
  );
}

export async function createReport(formData: FormData): Promise<void> {
  await changeReport(formData, async (tx, plan, latest, userId) => {
    if (latest) {
      return { error: "This month already has a report." };
    }
    if (plan.source.services.length === 0) {
      return { error: "This month has no goals to report on." };
    }
    const report = await tx.progressReport.create({
      data: {
        planId: plan.id,
        source: plan.source,
        text: draftText(plan.source, plan.nextGoals),
        revision: newRevision(),
        createdById: userId,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId: userId,
      action: "report.create",
      entityType: "ProgressReport",
      entityId: report.id,
      childId: plan.childId,
      after: { month: plan.month, version: 1 },
    });
    return { notice: "Draft written from the locked results. Check it before you approve it." };
  });
}

// Replaces the draft's wording, and the names it shows, with a new first draft.
export async function restartReport(formData: FormData): Promise<void> {
  await changeReport(formData, async (tx, plan, latest, userId) => {
    if (!latest || latest.status !== "DRAFT") {
      return { error: APPROVED };
    }
    await tx.progressReport.update({
      where: { id: latest.id },
      data: { source: plan.source, text: draftText(plan.source, plan.nextGoals), revision: newRevision(), aiModel: null },
    });
    await writeAudit(tx, {
      actorId: userId,
      action: "report.restart",
      entityType: "ProgressReport",
      entityId: latest.id,
      childId: plan.childId,
      after: { month: plan.month, version: latest.version },
    });
    return { notice: "The draft was written again from the locked results." };
  });
}

// Asks the AI service for the wording, for a month with no report yet or in place of a draft. The answer can take a
// minute, so no transaction is open while waiting; the draft is replaced only if nobody changed it meanwhile.
export async function writeReportWithAi(formData: FormData): Promise<void> {
  const user = await requireRole(["SPECIALIST"]);
  const planId = formText(formData, "planId");
  const before = await loadLockedPlan(prisma, { specialistId: user.id, planId });
  const reportBefore = before
    ? await prisma.progressReport.findFirst({
        where: { planId: before.id },
        orderBy: { version: "desc" },
        select: { status: true, revision: true },
      })
    : null;
  let refusal = "";
  if (before && before.source.summary.reported === 0) {
    refusal = "No progress was reported this month, so there is nothing for the AI to describe.";
  } else if (reportBefore?.status === "APPROVED") {
    refusal = APPROVED;
  }
  const draft = before && refusal === "" ? await writeAiDraft(before) : null;

  await changeReport(formData, async (tx, plan, latest, userId) => {
    if (refusal !== "") {
      return { error: refusal };
    }
    if (!draft || draft.text === null) {
      return { error: draft?.error ?? NOT_FOUND };
    }
    if (latest?.revision !== reportBefore?.revision || latest?.status === "APPROVED") {
      return { error: "The report was changed while the AI was writing, so the AI draft was not used. Try again." };
    }
    const data = { source: plan.source, text: draft.text, revision: newRevision(), aiModel: draft.model };
    const report = latest
      ? await tx.progressReport.update({ where: { id: latest.id }, data, select: { id: true, version: true } })
      : await tx.progressReport.create({
          data: { ...data, planId: plan.id, createdById: userId },
          select: { id: true, version: true },
        });
    await writeAudit(tx, {
      actorId: userId,
      action: "report.ai",
      entityType: "ProgressReport",
      entityId: report.id,
      childId: plan.childId,
      after: { month: plan.month, version: report.version, model: draft.model },
    });
    return { notice: "The AI wrote this draft. Check every part before you approve it." };
  });
}

// Opens a new version of an approved report, starting from its wording.
export async function correctReport(formData: FormData): Promise<void> {
  await changeReport(formData, async (tx, plan, latest, userId) => {
    if (!latest || latest.status !== "APPROVED") {
      return { error: "Only an approved report needs a correction. This one can still be edited." };
    }
    const version = latest.version + 1;
    const report = await tx.progressReport.create({
      data: {
        planId: plan.id,
        version,
        source: latest.source as Prisma.InputJsonValue,
        text: latest.text as Prisma.InputJsonValue,
        revision: newRevision(),
        aiModel: latest.aiModel,
        createdById: userId,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId: userId,
      action: "report.correct",
      entityType: "ProgressReport",
      entityId: report.id,
      childId: plan.childId,
      after: { month: plan.month, version },
    });
    return { notice: `Version ${version} is open for changes. Version ${latest.version} stays available until you approve it.` };
  });
}

const REVISION = z.string().regex(/^[a-z0-9]{8,40}$/);
const saveSchema = z.object({
  reportId: z.string().min(1),
  /** The revisions this page may replace: the last one it knows was saved, and any it sent without an answer. */
  seen: z.array(REVISION).min(1).max(50),
  /** The revision this save gives the report. */
  next: REVISION,
  approve: z.boolean(),
  text: z.unknown(),
});

export type ReportSaveInput = z.input<typeof saveSchema>;
export type ReportSave = { error: string; savedAt: string };

// Saves the wording and, when asked, approves it in the same step, so what is approved is what was on the screen.
export async function saveReport(input: ReportSaveInput): Promise<ReportSave> {
  const user = await requireRole(["SPECIALIST"]);
  const refuse = (error: string): ReportSave => ({ error, savedAt: "" });
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    return refuse("The report could not be read. Reload the page and try again.");
  }
  const { reportId, seen, next, approve } = parsed.data;

  return prisma.$transaction(async (tx): Promise<ReportSave> => {
    const report = await tx.progressReport.findFirst({
      where: { id: reportId, plan: { child: { specialistId: user.id } } },
      select: { source: true, version: true, plan: { select: { childId: true } } },
    });
    if (!report) {
      return refuse("That report was not found.");
    }
    const review = reviewText(parsed.data.text, readSource(report.source));
    if (review.text === null) {
      return refuse(review.error);
    }
    if (approve && review.text.highlights === "") {
      return refuse("Write the monthly highlights before you approve the report.");
    }
    const now = new Date();
    // The condition is part of the write, so two saves at once cannot both pass it.
    const written = await tx.progressReport.updateMany({
      where: { id: reportId, status: "DRAFT", revision: { in: seen } },
      data: {
        text: review.text,
        revision: next,
        ...(approve ? { status: "APPROVED", approvedById: user.id, approvedAt: now } : {}),
      },
    });
    if (written.count === 0) {
      const current = await tx.progressReport.findUnique({ where: { id: reportId }, select: { status: true } });
      return refuse(current?.status === "APPROVED" ? APPROVED : CHANGED);
    }
    await writeAudit(tx, {
      actorId: user.id,
      action: approve ? "report.approve" : "report.save",
      entityType: "ProgressReport",
      entityId: reportId,
      childId: report.plan.childId,
      after: { version: report.version, status: approve ? "APPROVED" : "DRAFT" },
    });
    return { error: "", savedAt: savedTimeLabel(now, getAppTimezone()) };
  });
}
