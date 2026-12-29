import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAppTimezone } from "@/lib/env";
import { writeAudit } from "@/server/audit/log";
import { requireRole } from "@/server/auth/guards";
import { calendarDate, formatChildDate } from "@/server/children/profile";
import { monthFromRoute } from "@/server/plans/rules";
import { renderReportPdf } from "@/server/reports/pdf";
import { readSource } from "@/server/reports/source";
import { readText } from "@/server/reports/text";

export const dynamic = "force-dynamic";

// The PDF of an approved report, for the child's own specialist. A draft has no PDF, so wording that nobody has
// approved cannot reach a parent. Every download is recorded.
export async function GET(request: Request, { params }: { params: Promise<{ id: string; month: string }> }) {
  const user = await requireRole(["SPECIALIST"]);
  const { id, month } = await params;
  const version = new URL(request.url).searchParams.get("version") ?? "";
  const monthStart = monthFromRoute(month);
  if (!monthStart || !/^[1-9]\d{0,5}$/.test(version)) {
    notFound();
  }
  const report = await prisma.progressReport.findFirst({
    where: {
      status: "APPROVED",
      version: Number(version),
      plan: { childId: id, month: new Date(`${monthStart}T00:00:00.000Z`), child: { specialistId: user.id } },
    },
    select: { id: true, version: true, source: true, text: true, approvedAt: true },
  });
  if (!report?.approvedAt) {
    notFound();
  }
  const source = readSource(report.source);
  const timeZone = getAppTimezone();
  const pdf = await renderReportPdf(source, readText(report.text), {
    version: report.version,
    approvedOn: formatChildDate(calendarDate(report.approvedAt, timeZone), "UTC"),
  });
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      actorId: user.id,
      action: "report.export",
      entityType: "ProgressReport",
      entityId: report.id,
      childId: id,
      after: { month, version: report.version },
    }),
  );
  // The file name carries the admission number instead of the child's name.
  const code = source.admissionNo.replace(/[^A-Za-z0-9-]/g, "");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Progress-report-${code}-${month}-v${report.version}.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
