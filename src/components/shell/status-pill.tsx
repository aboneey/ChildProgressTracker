import { statusPillClass, type StatusVariant } from "./status";

// A small label for a state: enrolment, goal progress, plan state, branch, or goal type.
export function StatusPill({ variant, children }: { variant: StatusVariant; children: React.ReactNode }) {
  return <span className={statusPillClass(variant)}>{children}</span>;
}
