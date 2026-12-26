"use server";

import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit/log";
import { finishWrite, formText, SERIALIZABLE, type WriteResult } from "@/server/catalogues/flow";
import {
  BUILT_IN_REASON,
  catalogueRowState,
  reviewCode,
  reviewName,
} from "@/server/catalogues/rules";
import { countChildrenUsingDiagnosis } from "./query";

// Every action checks the role itself. A server action is a separate endpoint and can
// be called without ever loading the page.

const BASE = "/admin/diagnoses";
const NOUN = "diagnosis";
const DUPLICATE = "A diagnosis with this name or short form already exists.";
const NOT_FOUND = "That diagnosis was not found. It may have been deleted.";

export async function createDiagnosis(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const rawName = formText(formData, "name");
  const rawCode = formText(formData, "code");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const rows = await tx.diagnosis.findMany({ select: { id: true, name: true, code: true } });
        const name = reviewName(rawName, { noun: NOUN, others: rows });
        if (name.error) {
          return { error: name.error };
        }
        const code = reviewCode(rawCode, { others: rows });
        if (code.error) {
          return { error: code.error };
        }
        const last = await tx.diagnosis.aggregate({ _max: { sortOrder: true } });
        const created = await tx.diagnosis.create({
          data: {
            name: name.name,
            code: code.code,
            sortOrder: (last._max.sortOrder ?? 0) + 10,
          },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "diagnosis.create",
          entityType: "Diagnosis",
          entityId: created.id,
          after: { name: name.name, code: code.code, active: true },
        });
        return { notice: `Added ${name.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function updateDiagnosis(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const rawName = formText(formData, "name");
  const rawCode = formText(formData, "code");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const rows = await tx.diagnosis.findMany({
          select: { id: true, name: true, code: true, isOther: true, active: true },
        });
        const target = rows.find((row) => row.id === id);
        if (!target) {
          return { error: NOT_FOUND };
        }
        if (target.isOther) {
          return { error: BUILT_IN_REASON };
        }
        const name = reviewName(rawName, { noun: NOUN, others: rows, selfId: id });
        if (name.error) {
          return { error: name.error };
        }
        const code = reviewCode(rawCode, { others: rows, selfId: id });
        if (code.error) {
          return { error: code.error };
        }
        await tx.diagnosis.update({ where: { id }, data: { name: name.name, code: code.code } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "diagnosis.update",
          entityType: "Diagnosis",
          entityId: id,
          before: { name: target.name, code: target.code },
          after: { name: name.name, code: code.code },
        });
        return { notice: `Saved ${name.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function setDiagnosisActive(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const active = formText(formData, "active") === "true";

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.diagnosis.findUnique({ where: { id } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const state = catalogueRowState({
          isOther: target.isOther,
          active: target.active,
          inUse: await countChildrenUsingDiagnosis(tx, id),
          noun: NOUN,
        });
        if (!state.canToggle) {
          return { error: state.toggleReason };
        }
        await tx.diagnosis.update({ where: { id }, data: { active } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: active ? "diagnosis.activate" : "diagnosis.deactivate",
          entityType: "Diagnosis",
          entityId: id,
          before: { active: target.active },
          after: { active },
        });
        return { notice: active ? `${target.name} is active.` : `${target.name} is deactivated.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function deleteDiagnosis(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.diagnosis.findUnique({ where: { id } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const state = catalogueRowState({
          isOther: target.isOther,
          active: target.active,
          inUse: await countChildrenUsingDiagnosis(tx, id),
          noun: NOUN,
        });
        if (!state.canDelete) {
          return { error: state.deleteReason };
        }
        await tx.diagnosis.delete({ where: { id } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "diagnosis.delete",
          entityType: "Diagnosis",
          entityId: id,
          before: { name: target.name, code: target.code, active: target.active },
        });
        return { notice: `Deleted ${target.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}
