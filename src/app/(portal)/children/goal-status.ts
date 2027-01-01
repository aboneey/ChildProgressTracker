import type { StatusVariant } from "@/components/shell/status";
import type { GoalStatus } from "@/server/plans/progress";

export { GOAL_STATUS_LABEL } from "@/server/plans/progress";

export const GOAL_STATUS_VARIANT = {
  ACHIEVED: "achieved",
  IN_PROGRESS: "in-progress",
  WITH_SUPPORT: "with-support",
} as const satisfies Record<GoalStatus, StatusVariant>;
