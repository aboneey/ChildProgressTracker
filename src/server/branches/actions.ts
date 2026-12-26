"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit/log";
import { countChildrenInBranch } from "./query";
import {
  reviewBranchName,
  reviewDeactivation,
  reviewDeletion,
  type BranchSummary,
} from "./rules";

// Every action checks the role itself. The admin layout guards the page, but a server
// action is its own endpoint and can be called without ever loading the page.

const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } as const;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function branchPath(kind: "error" | "notice", message: string): string {
  return `/admin/branches?${kind}=${encodeURIComponent(message)}`;
}

async function allBranches(tx: Prisma.TransactionClient): Promise<BranchSummary[]> {
  return tx.branch.findMany({ select: { id: true, name: true, active: true } });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

// A serializable transaction can be rejected when two administrators act at once.
function isConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
}

// Runs the work, then redirects. redirect() works by throwing, so it must stay outside
// the try block or it would be mistaken for a failure.
async function finish(work: () => Promise<{ error: string } | { notice: string }>): Promise<never> {
  let result: { error: string } | { notice: string };
  try {
    result = await work();
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirect(branchPath("error", "A branch with this name already exists."));
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      redirect(branchPath("error", "Children still belong to this branch, so it cannot be deleted. Deactivate it instead."));
    }
    if (isConflict(error)) {
      redirect(branchPath("error", "Someone else changed the branches at the same time. Try again."));
    }
    throw error;
  }
  if ("error" in result) {
    redirect(branchPath("error", result.error));
  }
  redirect(branchPath("notice", result.notice));
}

export async function createBranch(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const raw = text(formData, "name");

  await finish(() =>
    prisma.$transaction(async (tx) => {
      const branches = await allBranches(tx);
      const reviewed = reviewBranchName(raw, branches);
      if (reviewed.error) {
        return { error: reviewed.error };
      }
      const last = await tx.branch.aggregate({ _max: { sortOrder: true } });
      const created = await tx.branch.create({
        data: { name: reviewed.name, sortOrder: (last._max.sortOrder ?? 0) + 10 },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        action: "branch.create",
        entityType: "Branch",
        entityId: created.id,
        after: { name: reviewed.name, active: true },
      });
      return { notice: `Added ${reviewed.name}.` };
    }, SERIALIZABLE),
  );
}

export async function renameBranch(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = text(formData, "id");
  const raw = text(formData, "name");

  await finish(() =>
    prisma.$transaction(async (tx) => {
      const branches = await allBranches(tx);
      const target = branches.find((branch) => branch.id === id);
      if (!target) {
        return { error: "That branch was not found. It may have been deleted." };
      }
      const reviewed = reviewBranchName(raw, branches, id);
      if (reviewed.error) {
        return { error: reviewed.error };
      }
      await tx.branch.update({ where: { id }, data: { name: reviewed.name } });
      await writeAudit(tx, {
        actorId: actor.id,
        action: "branch.update",
        entityType: "Branch",
        entityId: id,
        before: { name: target.name },
        after: { name: reviewed.name },
      });
      return { notice: `Renamed to ${reviewed.name}.` };
    }, SERIALIZABLE),
  );
}

export async function setBranchActive(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = text(formData, "id");
  const active = text(formData, "active") === "true";

  await finish(() =>
    prisma.$transaction(async (tx) => {
      const branches = await allBranches(tx);
      const target = branches.find((branch) => branch.id === id);
      if (!target) {
        return { error: "That branch was not found. It may have been deleted." };
      }
      if (!active) {
        const blocked = reviewDeactivation(target, branches);
        if (blocked.error) {
          return { error: blocked.error };
        }
      }
      await tx.branch.update({ where: { id }, data: { active } });
      await writeAudit(tx, {
        actorId: actor.id,
        action: active ? "branch.activate" : "branch.deactivate",
        entityType: "Branch",
        entityId: id,
        before: { active: target.active },
        after: { active },
      });
      return { notice: active ? `${target.name} is active.` : `${target.name} is deactivated.` };
    }, SERIALIZABLE),
  );
}

export async function deleteBranch(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = text(formData, "id");

  await finish(() =>
    prisma.$transaction(async (tx) => {
      const branches = await allBranches(tx);
      const target = branches.find((branch) => branch.id === id);
      if (!target) {
        return { error: "That branch was not found. It may have been deleted." };
      }
      const childCount = await countChildrenInBranch(tx, id);
      const blocked = reviewDeletion(target, branches, childCount);
      if (blocked.error) {
        return { error: blocked.error };
      }
      await tx.branch.delete({ where: { id } });
      await writeAudit(tx, {
        actorId: actor.id,
        action: "branch.delete",
        entityType: "Branch",
        entityId: id,
        before: { name: target.name, active: target.active },
      });
      return { notice: `Deleted ${target.name}.` };
    }, SERIALIZABLE),
  );
}
