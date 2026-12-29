"use client";

import { useRouter } from "next/navigation";

// The month heading of the plan page. Choosing a month opens that month's plan (current or historical).
export function PlanMonthSelect({
  childId,
  selected,
  options,
}: {
  childId: string;
  /** The month shown now, as YYYY-MM. */
  selected: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <select
      aria-label="Plan month"
      className="plan-month-select"
      value={selected}
      onChange={(event) => router.push(`/children/${encodeURIComponent(childId)}/plans/${event.target.value}`)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
