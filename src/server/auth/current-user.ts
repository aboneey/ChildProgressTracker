import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Role } from "./roles";
import {
  hashSessionToken,
  isStoredSessionExpired,
  readSessionToken,
  touchSession,
} from "./session";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  sessionId: string;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await readSessionToken();
  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: true },
  });
  if (!session || !session.user.active || isStoredSessionExpired(session)) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    }
    return null;
  }

  await touchSession(session.id, session.lastSeenAt);

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    mustChangePassword: session.user.mustChangePassword,
    sessionId: session.id,
  };
});
