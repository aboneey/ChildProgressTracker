import { kpiValueClass, type KpiTone } from "./status";

// A summary figure for a dashboard, such as "Active students: 64". The number is coloured by tone,
// and the label is always shown in text so the meaning does not depend on colour.
export function KpiCard({ label, value, tone = "neutral" }: { label: string; value: string; tone?: KpiTone }) {
  return (
    <div className="kpi-card">
      <p className="kpi-label">{label}</p>
      <p className={kpiValueClass(tone)}>{value}</p>
    </div>
  );
}
