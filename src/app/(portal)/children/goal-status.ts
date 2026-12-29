import type { StatusVariant } from "@/components/shell/status";
import type { GoalStatus } from "@/server/plans/progress";

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  ACHIEVED: "Achieved",
  IN_PROGRESS: "In Progress",
  WITH_SUPPORT: "With Support",
};

export const GOAL_STATUS_VARIANT = {
  ACHIEVED: "achieved",
  IN_PROGRESS: "in-progress",
  WITH_SUPPORT: "with-support",
} as const satisfies Record<GoalStatus, StatusVariant>;
