import type { Prisma } from "@prisma/client";
import type { Role } from "@/server/auth/roles";

export function childScope(role: Role, userId: string): Prisma.ChildWhereInput {
  if (role === "ADMIN") {
    return {};
  }
  if (role === "SPECIALIST") {
    return { specialistId: userId };
  }
  return { assignments: { some: { userId } } };
}

// Who may enrol a child and edit a child's record. Administrators work with any child. A specialist
// works only with children they are the specialist for (see childScope), and cannot change that.
export function canManageChildren(role: Role): boolean {
  return role === "ADMIN" || role === "SPECIALIST";
}

// The child specialist a saved record gets. A specialist always stays the specialist of the child
// they are working with, whatever the form says; an administrator chooses freely.
export function specialistForSave(
  role: Role,
  userId: string,
  currentSpecialistId: string | null,
  submitted: string,
): string {
  if (role === "SPECIALIST") {
    return currentSpecialistId ?? userId;
  }
  return submitted;
}

export function canViewChild(
  role: Role,
  userId: string,
  child: { specialistId: string; therapistIds: string[] },
): boolean {
  if (role === "ADMIN") {
    return true;
  }
  if (role === "SPECIALIST") {
    return child.specialistId === userId;
  }
  return child.therapistIds.includes(userId);
}
