import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageStatus } from "@/components/admin/manage-table";
import { StatusPill } from "@/components/shell/status-pill";
import { completedSteps } from "@/components/shell/workspace";
import { ChildWorkspaceHeader } from "@/components/shell/workspace-header";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { ageLabel, calendarDate } from "@/server/children/profile";
import { visibleChild } from "@/server/children/query";
import { savedTimeLabel } from "@/server/plans/progress";
import { planMonthsForChild } from "@/server/plans/query";
import { monthFromRoute, monthLabel } from "@/server/plans/rules";
import { correctReport, createReport, writeReportWithAi } from "@/server/reports/actions";
import { aiReady } from "@/server/reports/ai";
import { loadLockedPlan } from "@/server/reports/data";
import { readSource, summaryLine } from "@/server/reports/source";
import { readText } from "@/server/reports/text";
import { PlanMonthSelect } from "../../../plan-month-select";
import { AiPrivacyNote, AiSubmitButton } from "../../../report-ai";
import { ReportEditor } from "../../../report-editor";
import { ReportResults } from "../../../report-results";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress report" };

// The progress report of one locked month (AI Progress Reports mockup): the month's results on one side, and the
// report for parents on the other.
export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; month: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const user = await requireRole(["SPECIALIST"]);
  const { id, month } = await params;
  const query = await searchParams;
  const child = await visibleChild(user, id);
  const monthStart = monthFromRoute(month);
  if (!child || !monthStart) {
    notFound();
  }
  const plan = await loadLockedPlan(prisma, { specialistId: user.id, childId: child.id, month });
  if (!plan) {
    notFound();
  }
  const [reports, planMonths] = await Promise.all([
    prisma.progressReport.findMany({
      where: { planId: plan.id },
      orderBy: { version: "desc" },
      select: {
        id: true,
        version: true,
        status: true,
        source: true,
        text: true,
        revision: true,
        aiModel: true,
        updatedAt: true,
        approvedAt: true,
        approvedBy: { select: { name: true } },
      },
    }),
    planMonthsForChild(child.id),
  ]);
  const timeZone = getAppTimezone();
  const report = reports[0];
  const source = report ? readSource(report.source) : plan.source;
  const approved = reports.filter((entry) => entry.status === "APPROVED");
  const pdfHref = (version: number) => `/children/${encodeURIComponent(child.id)}/reports/${month}/pdf?version=${version}`;
  const notes = Object.fromEntries(plan.notes);
  const heading = monthLabel(monthStart);
  const canUseAi = aiReady() && plan.source.summary.reported > 0;

  return (
    <div className="stack">
      <ChildWorkspaceHeader
        role={user.role}
        childId={child.id}
        name={child.name}
        admissionNo={child.code}
        age={ageLabel(child.dateOfBirth.toISOString().slice(0, 10), calendarDate(new Date(), timeZone))}
        branch={child.branch.name}
        active={child.status === "ACTIVE"}
        current="progress"
        completed={completedSteps(child)}
      />
      <div className="plan-heading">
        <h2>Progress report</h2>
        <PlanMonthSelect
          section="reports"
          childId={child.id}
          selected={month}
          options={planMonths
            .filter((entry) => entry.status === "LOCKED")
            .map((entry) => ({ value: entry.month, label: monthLabel(`${entry.month}-01`) }))}
        />
        <div className="plan-status">
          {!report ? <StatusPill variant="inactive">Not started</StatusPill> : null}
          {report?.status === "DRAFT" ? <StatusPill variant="draft">{report.aiModel ? "AI draft for your review" : "Draft for your review"}</StatusPill> : null}
          {report?.status === "APPROVED" ? <StatusPill variant="active">Approved</StatusPill> : null}
        </div>
      </div>
      <ManageStatus error={query.error} notice={query.notice} />

      <div className="report-layout">
        <section className="panel report-source" aria-labelledby="report-source-title">
          <h3 id="report-source-title">Locked results</h3>
          <p className="hint">Taken from the locked {heading} plan. These figures cannot be edited.</p>
          <p>
            <strong>{summaryLine(source.summary)}</strong>
          </p>
          <table className="report-table">
            <caption className="sr-only">Results by service</caption>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Goals</th>
                <th scope="col">Avg</th>
                <th scope="col">Achieved</th>
              </tr>
            </thead>
            <tbody>
              {source.services.map((service) => (
                <tr key={service.therapyId}>
                  <th scope="row">{service.name}</th>
                  <td>{service.summary.total}</td>
                  <td>{service.summary.average === null ? "–" : `${service.summary.average}%`}</td>
                  <td>{service.summary.achieved}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {approved.length > 0 ? (
            <div>
              <h4>PDF for parents</h4>
              <ul className="report-versions">
                {approved.map((entry) => (
                  <li key={entry.version}>
                    {/* A plain link: the app's own link would fetch the file before it is asked for. */}
                    <a href={pdfHref(entry.version)} download>
                      Version {entry.version}
                    </a>
                    <span className="hint">
                      {" "}
                      approved {entry.approvedAt ? savedTimeLabel(entry.approvedAt, timeZone) : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {!report ? (
          <section className="panel form">
            <h3>Report for parents</h3>
            {source.services.length === 0 ? (
              <p>{heading} has no goals to report on.</p>
            ) : (
              <>
                <p>
                  Start with a draft written from the locked results. You can change the wording before you approve it.
                </p>
                {canUseAi ? (
                  <form action={writeReportWithAi} className="form">
                    <input type="hidden" name="planId" value={plan.id} />
                    <AiPrivacyNote />
                    <AiSubmitButton label="Write with AI" />
                  </form>
                ) : null}
                <form action={createReport}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <button className={canUseAi ? "button secondary" : "button"} type="submit">
                    {canUseAi ? "Write without AI" : "Write the draft"}
                  </button>
                </form>
                {!aiReady() ? <p className="hint">AI writing is not set up on this server yet.</p> : null}
              </>
            )}
          </section>
        ) : report.status === "DRAFT" ? (
          <ReportEditor
            key={`${report.id}-${report.revision}`}
            planId={plan.id}
            reportId={report.id}
            revision={report.revision}
            initial={readText(report.text)}
            source={source}
            notes={notes}
            savedAt={savedTimeLabel(report.updatedAt, timeZone)}
            aiReady={canUseAi}
          />
        ) : (
          <div className="stack">
            <ReportReadOnly source={source} text={readText(report.text)} />
            <div className="intake-footer">
              <p className="intake-summary">
                Approved by {report.approvedBy?.name}
                {report.approvedAt ? `, ${savedTimeLabel(report.approvedAt, timeZone)}` : ""}
              </p>
              <div className="row-actions">
                <form action={correctReport}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <button className="button secondary" type="submit">
                    Make a correction
                  </button>
                </form>
                <a className="button" href={pdfHref(report.version)} download>
                  Export parent PDF
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ReportReadOnly({ source, text }: { source: ReturnType<typeof readSource>; text: ReturnType<typeof readText> }) {
  return (
    <section className="panel report-paper" aria-label="Report for parents">
      <h3>Highlights of the month</h3>
      <p className="report-text">{text.highlights}</p>
      {source.services.map((service, index) => (
        <div key={service.therapyId} className="report-service">
          <h4>{service.name}</h4>
          <ReportResults service={service} />
          {text.services[index].summary ? <p className="report-text">{text.services[index].summary}</p> : null}
          {text.services[index].nextFocus ? (
            <p className="report-text">
              <strong>Next month:</strong> {text.services[index].nextFocus}
            </p>
          ) : null}
        </div>
      ))}
      {text.homeActivities ? (
        <div className="report-service">
          <h4>Activities to try at home</h4>
          <p className="report-text">{text.homeActivities}</p>
        </div>
      ) : null}
    </section>
  );
}
