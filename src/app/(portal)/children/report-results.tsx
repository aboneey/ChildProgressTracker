import { StatusPill } from "@/components/shell/status-pill";
import { summaryLine, type ReportService } from "@/server/reports/source";
import { GOAL_STATUS_LABEL, GOAL_STATUS_VARIANT } from "./goal-status";

// One service's results as the report states them.
export function ReportResults({ service }: { service: ReportService }) {
  return (
    <>
      <p className="hint">{summaryLine(service.summary)}</p>
      <ul className="report-results">
        {service.goals.map((goal, index) => (
          <li key={index}>
            <span>{goal.title}</span>
            {goal.status === null ? (
              <StatusPill variant="inactive">Not reported</StatusPill>
            ) : (
              <StatusPill variant={GOAL_STATUS_VARIANT[goal.status]}>
                {goal.percent}% {GOAL_STATUS_LABEL[goal.status]}
              </StatusPill>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
