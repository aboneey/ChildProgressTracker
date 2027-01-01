// The PDF parents receive. It prints the report's stored results and approved wording, and nothing else: the
// specialist's own notes are not in the report, so they cannot reach it.

import path from "node:path";
import PDFDocument from "pdfkit";
import { GOAL_STATUS_LABEL } from "@/server/plans/progress";
import { monthLabel } from "@/server/plans/rules";
import { summaryLine, type ReportSource } from "./source";
import { printable, type ReportText } from "./text";

const FONT = path.join(process.cwd(), "assets", "fonts", "NotoSans-Regular.ttf");
const BOLD = path.join(process.cwd(), "assets", "fonts", "NotoSans-Bold.ttf");
const INK = "#1e293b";
const MUTED = "#475569";
const BLUE = "#1d4ed8";
const LINE = "#cbd5e1";
const STATUS_COLOUR = { ACHIEVED: "#15803d", IN_PROGRESS: BLUE, WITH_SUPPORT: "#92400e" } as const;
const MARGIN = 48;
const FOOTER = 34;

export function renderReportPdf(
  source: ReportSource,
  text: ReportText,
  meta: { version: number; approvedOn: string },
): Promise<Buffer> {
  const name = printable(source.childName) || source.admissionNo;
  const month = monthLabel(source.month);
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGIN, left: MARGIN, right: MARGIN, bottom: MARGIN + FOOTER },
    font: FONT,
    bufferPages: true,
    info: { Title: `Monthly progress report, ${month}`, Author: "Evolution Child Development Center" },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - MARGIN - FOOTER;
  // Starts a new page when fewer than this many points are left, so a heading is never alone at the foot of a page.
  const keep = (points: number) => {
    if (doc.y + points > bottom()) {
      doc.addPage();
    }
  };
  const line = (value: string, size: number, colour: string, font = FONT) =>
    doc.font(font).fontSize(size).fillColor(colour).text(value, MARGIN, doc.y, { width, lineGap: 2 });
  const heading = (value: string) => {
    keep(70);
    doc.moveDown(0.9);
    line(value, 13, BLUE, BOLD);
    doc.moveDown(0.2);
  };
  const labelled = (label: string, value: string) => {
    if (value === "") {
      return;
    }
    keep(40);
    doc.moveDown(0.4);
    line(label, 10, INK, BOLD);
    line(value, 10.5, INK);
  };

  line(`Evolution Child Development Center · ${printable(source.branch)}`, 11, MUTED, BOLD);
  line(`Monthly progress report: ${month}`, 19, INK, BOLD);
  doc.moveDown(0.3);
  line(
    [name, `Adm no. ${source.admissionNo}`, source.age ? `Age ${source.age}` : "", `Specialist: ${printable(source.specialist)}`]
      .filter(Boolean)
      .join(" · "),
    10.5,
    MUTED,
  );
  doc.moveDown(0.6);
  doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).lineWidth(1).strokeColor(LINE).stroke();

  heading("Highlights of the month");
  line(text.highlights, 10.5, INK);
  doc.moveDown(0.3);
  line(summaryLine(source.summary), 10.5, INK, BOLD);

  source.services.forEach((service, index) => {
    heading(printable(service.name));
    line(summaryLine(service.summary), 10, MUTED);
    doc.moveDown(0.3);
    for (const goal of service.goals) {
      const result = goal.status === null ? "Not reported" : `${GOAL_STATUS_LABEL[goal.status]}, ${goal.percent}%`;
      const resultWidth = 130;
      const title = printable(goal.title) || "Goal";
      const titleWidth = width - resultWidth - 12;
      const height = doc.font(FONT).fontSize(10.5).heightOfString(title, { width: titleWidth, lineGap: 2 });
      keep(height + 4);
      const y = doc.y;
      doc.fillColor(INK).text(title, MARGIN, y, { width: titleWidth, lineGap: 2 });
      doc
        .font(BOLD)
        .fontSize(10)
        .fillColor(goal.status === null ? MUTED : STATUS_COLOUR[goal.status])
        .text(result, MARGIN + width - resultWidth, y, { width: resultWidth, align: "right" });
      doc.y = y + height + 4;
      doc.x = MARGIN;
    }
    labelled("How it went", text.services[index].summary);
    labelled("Next month", text.services[index].nextFocus);
  });

  if (text.homeActivities !== "") {
    heading("Activities to try at home");
    line(text.homeActivities, 10.5, INK);
  }

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; page < pages; page += 1) {
    doc.switchToPage(page);
    // Writing below the bottom margin would otherwise start a new page.
    doc.page.margins.bottom = 0;
    const version = meta.version > 1 ? ` · Version ${meta.version}, replaces earlier versions` : "";
    doc
      .font(FONT)
      .fontSize(8.5)
      .fillColor(MUTED)
      .text(`${name} · ${month} · Approved ${meta.approvedOn}${version} · Page ${page + 1} of ${pages}`, MARGIN, doc.page.height - MARGIN - 10, {
        width,
        align: "center",
        lineBreak: false,
      });
  }
  doc.end();
  return done;
}
