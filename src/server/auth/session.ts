import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { sessionExpired } from "./session-policy";

export const SESSION_COOKIE = "cpt_session";

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function sessionLimits() {
  const env = getEnv();
  return {
    idleMs: env.SESSION_IDLE_MINUTES * 60 * 1000,
    maxMs: env.SESSION_MAX_HOURS * 60 * 60 * 1000,
    secure: env.SESSION_COOKIE_SECURE === "true",
  };
}

export async function createSession(userId: string): Promise<void> {
  const { maxMs, secure } = sessionLimits();
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + maxMs);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
      lastSeenAt: now,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(token) },
    });
  }
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: sessionLimits().secure,
    path: "/",
    maxAge: 0,
  });
}

export async function readSessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

export async function touchSession(sessionId: string, lastSeenAt: Date): Promise<void> {
  if (Date.now() - lastSeenAt.getTime() < 60 * 1000) {
    return;
  }
  await prisma.session.update({
    where: { id: sessionId },
    data: { lastSeenAt: new Date() },
  });
}

export function isStoredSessionExpired(session: {
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}): boolean {
  const { idleMs, maxMs } = sessionLimits();
  const now = new Date();
  if (now >= session.expiresAt) {
    return true;
  }
  return sessionExpired({
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    now,
    idleMs,
    maxMs,
  });
}
