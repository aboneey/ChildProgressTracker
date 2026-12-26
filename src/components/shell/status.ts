// Pure helpers for the shared status components. No React or framework imports, so the tests can
// load this file directly. The class names come from the Evolution CDC theme (src/styles) and from
// the small set of additions in globals.css.

export const STATUS_VARIANTS = [
  "active",
  "achieved",
  "in-progress",
  "with-support",
  "draft",
  "rollover-due",
  "inactive",
  "paused",
  "branch",
  "catalog",
  "custom",
  "ai",
] as const;

export type StatusVariant = (typeof STATUS_VARIANTS)[number];

const VARIANT_CLASS: Record<StatusVariant, string> = {
  active: "badge-status--achieved",
  achieved: "badge-status--achieved",
  "in-progress": "badge-status--in-progress",
  "with-support": "badge-status--with-support",
  draft: "badge-status--with-support",
  "rollover-due": "badge-status--rollover-due",
  inactive: "status-pill-neutral",
  paused: "status-pill-neutral",
  branch: "badge-branch",
  catalog: "badge-goal-catalog",
  custom: "badge-goal-custom",
  ai: "badge-ai-draft",
};

export function statusPillClass(variant: StatusVariant): string {
  return `pill ${VARIANT_CLASS[variant]}`;
}

export const KPI_TONES = ["primary", "success", "warning", "danger", "neutral"] as const;
export type KpiTone = (typeof KPI_TONES)[number];

export function kpiValueClass(tone: KpiTone): string {
  return `kpi-value kpi-value--${tone}`;
}

// Goal progress moves in steps of 10 (see the plan, section 3.3). Values outside 0–100 are clamped,
// and anything that is not a number is treated as 0 so a bad value cannot render a broken bar.
export function snapPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.min(100, Math.max(0, value));
  return Math.round(clamped / 10) * 10;
}
