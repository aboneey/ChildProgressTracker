"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole, requireUser } from "./guards";
import { loginThrottle } from "./login-throttle";
import {
  dummyPasswordHash,
  hashPassword,
  passwordProblem,
  verifyPassword,
} from "./password";
import { isRole } from "./roles";
import { reviewUserBranch } from "@/server/users/branch";
import { writeAudit } from "@/server/audit/log";
import {
  reviewDeactivation,
  reviewRoleChange,
  type AccountSummary,
} from "./account-rules";
import { clearSessionCookie, createSession } from "./session";

export type FormState = { error: string; email?: string };

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fail = (error: string): FormState => ({ error, email });

  if (!email || !password) {
    return fail("Enter your email and password.");
  }
  if (password.length > 200) {
    return fail("Email or password is incorrect.");
  }
  if (loginThrottle.blocked(email, Date.now())) {
    return fail("Too many attempts. Wait a few minutes and try again.");
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const hash = user?.passwordHash ?? (await dummyPasswordHash());
  const valid = await verifyPassword(password, hash);
  if (!user || !valid) {
    loginThrottle.record(email, Date.now());
    return fail("Email or password is incorrect.");
  }
  if (!user.active) {
    return fail("This account is deactivated. Ask an administrator to restore it.");
  }

  loginThrottle.clear(email);
  await createSession(user.id);
  redirect(user.mustChangePassword ? "/account/password" : "/");
}

export async function signOut(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const next = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordProblem(next);
  if (problem) {
    return { error: problem };
  }
  if (next !== confirm) {
    return { error: "The two passwords do not match." };
  }

  if (!user.mustChangePassword) {
    const current = String(formData.get("current") ?? "");
    const stored = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!stored || !(await verifyPassword(current, stored.passwordHash))) {
      return { error: "The current password is incorrect." };
    }
  }

  const passwordHash = await hashPassword(next);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.session.deleteMany({
      where: { userId: user.id, id: { not: user.sessionId } },
    });
    await writeAudit(tx, {
      actorId: user.id,
      action: "user.password.change",
      entityType: "User",
      entityId: user.id,
      after: { mustChangePassword: false },
    });
  });
  redirect("/");
}

function accountPath(kind: "error" | "notice", message: string): string {
  return `/admin/users?${kind}=${encodeURIComponent(message)}`;
}

async function accountSummaries(): Promise<AccountSummary[]> {
  return prisma.user.findMany({ select: { id: true, role: true, active: true } });
}

export async function createAccount(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  const roleValue = text(formData, "role");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (name.length < 1 || name.length > 80) {
    redirect(accountPath("error", "Enter a name up to 80 characters."));
  }
  if (!email.includes("@") || email.length > 200) {
    redirect(accountPath("error", "Enter a valid email address."));
  }
  if (!isRole(roleValue)) {
    redirect(accountPath("error", "Choose a role."));
  }
  const problem = passwordProblem(password);
  if (problem) {
    redirect(accountPath("error", problem));
  }
  if (password !== confirm) {
    redirect(accountPath("error", "The two passwords do not match."));
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    redirect(accountPath("error", "An account with this email already exists."));
  }
  const branches = await prisma.branch.findMany({ select: { id: true, name: true, active: true } });
  const branch = reviewUserBranch(roleValue, text(formData, "branchId"), branches, null);
  if (branch.error) {
    redirect(accountPath("error", branch.error));
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        email,
        role: roleValue,
        branchId: branch.branchId,
        passwordHash,
        mustChangePassword: true,
      },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.create",
      entityType: "User",
      entityId: created.id,
      after: { name, email, role: roleValue, branchId: branch.branchId, active: true, mustChangePassword: true },
    });
  });
  redirect(accountPath("notice", `Created an account for ${name}.`));
}

export async function setAccountActive(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const userId = text(formData, "userId");
  const active = text(formData, "active") === "true";
  const accounts = await accountSummaries();
  const account = accounts.find((candidate) => candidate.id === userId);
  if (!account) {
    redirect(accountPath("error", "That account was not found."));
  }
  if (!active) {
    const blocked = reviewDeactivation(account, accounts, actor.id);
    if (blocked) {
      redirect(accountPath("error", blocked));
    }
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { active } });
    if (!active) {
      await tx.session.deleteMany({ where: { userId } });
    }
    await writeAudit(tx, {
      actorId: actor.id,
      action: active ? "user.activate" : "user.deactivate",
      entityType: "User",
      entityId: userId,
      before: { active: account.active },
      after: { active },
    });
  });
  redirect(accountPath("notice", active ? "Account activated." : "Account deactivated."));
}

export async function setAccountRole(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const userId = text(formData, "userId");
  const roleValue = text(formData, "role");
  if (!isRole(roleValue)) {
    redirect(accountPath("error", "Choose a role."));
  }
  const accounts = await accountSummaries();
  const account = accounts.find((candidate) => candidate.id === userId);
  if (!account) {
    redirect(accountPath("error", "That account was not found."));
  }
  const blocked = reviewRoleChange(account, accounts, roleValue);
  if (blocked) {
    redirect(accountPath("error", blocked));
  }
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { branchId: true } });
  const branches = await prisma.branch.findMany({ select: { id: true, name: true, active: true } });
  const branch = reviewUserBranch(roleValue, text(formData, "branchId"), branches, current?.branchId ?? null);
  if (branch.error) {
    redirect(accountPath("error", branch.error));
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { role: roleValue, branchId: branch.branchId } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.update",
      entityType: "User",
      entityId: userId,
      before: { role: account.role, branchId: current?.branchId ?? null },
      after: { role: roleValue, branchId: branch.branchId },
    });
  });
  redirect(accountPath("notice", "Account updated."));
}

export async function setTemporaryPassword(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const userId = text(formData, "userId");
  if (userId === actor.id) {
    redirect(accountPath("error", "Change your own password from Change my password on the dashboard."));
  }
  const account = await prisma.user.findUnique({ where: { id: userId } });
  if (!account) {
    redirect(accountPath("error", "That account was not found."));
  }
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordProblem(password);
  if (problem) {
    redirect(accountPath("error", problem));
  }
  if (password !== confirm) {
    redirect(accountPath("error", "The two passwords do not match."));
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: true },
    });
    await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.password.temporary",
      entityType: "User",
      entityId: userId,
      after: { mustChangePassword: true },
    });
  });
  redirect(accountPath("notice", "Password updated. The person must choose a new one at next sign-in."));
}
