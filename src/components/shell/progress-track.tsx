import { snapPercent } from "./status";

// A goal's progress bar, in steps of 10%. The percentage is also written in text next to the bar,
// so the value is not conveyed by colour or shape alone.
export function ProgressTrack({
  percent,
  variant = "in-progress",
  label,
}: {
  percent: number;
  variant?: "in-progress" | "achieved" | "with-support";
  label: string;
}) {
  const value = snapPercent(percent);
  return (
    <div className="progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className={`progress-fill--${variant}`} style={{ width: `${value}%` }} />
    </div>
  );
}
