export const ROLES = ["ADMIN", "STAFF", "SPECIALIST"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  STAFF: "Therapist",
  SPECIALIST: "Child Specialist",
};

export function isRole(value: string): value is Role {
  return ROLES.some((role) => role === value);
}
