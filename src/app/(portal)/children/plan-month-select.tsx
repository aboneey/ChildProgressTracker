"use client";

import { useRouter } from "next/navigation";

// The month heading of the plan and report pages. Choosing a month opens that month (current or historical).
export function PlanMonthSelect({
  childId,
  selected,
  options,
  section = "plans",
}: {
  childId: string;
  /** The month shown now, as YYYY-MM. */
  selected: string;
  options: { value: string; label: string }[];
  section?: "plans" | "reports";
}) {
  const router = useRouter();
  return (
    <select
      aria-label={section === "plans" ? "Plan month" : "Report month"}
      className="plan-month-select"
      value={selected}
      onChange={(event) => router.push(`/children/${encodeURIComponent(childId)}/${section}/${event.target.value}`)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
