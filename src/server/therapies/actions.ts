"use server";

import { prisma } from "@/lib/db";
import { requireRole } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit/log";
import {
  finishWrite,
  formChecked,
  formText,
  SERIALIZABLE,
  type WriteResult,
} from "@/server/catalogues/flow";
import {
  BUILT_IN_REASON,
  catalogueRowState,
  reviewCode,
  reviewName,
} from "@/server/catalogues/rules";
import { therapistDeleteReason } from "./assignment";
import { reviewShortName, reviewType } from "./rules";
import { countChildrenUsingTherapy } from "./query";

// Every action checks the role itself. A server action is a separate endpoint and can be
// called without ever loading the page.
//
// Therapists are not managed here. Their qualifications are stored separately and are only
// read by this screen to refuse a delete.

const BASE = "/admin/therapies";
const NOUN = "therapy";
const DUPLICATE = "A therapy with this name or short form already exists.";
const NOT_FOUND = "That therapy was not found. It may have been deleted.";

export async function createTherapy(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const rawName = formText(formData, "name");
  const rawCode = formText(formData, "code");
  const rawShortName = formText(formData, "shortName");
  const rawType = formText(formData, "kind");
  const takesGoals = formChecked(formData, "takesGoals");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const rows = await tx.therapy.findMany({
          select: { id: true, name: true, code: true, shortName: true },
        });
        const name = reviewName(rawName, { noun: NOUN, others: rows });
        if (name.error) {
          return { error: name.error };
        }
        const code = reviewCode(rawCode, { others: rows });
        if (code.error) {
          return { error: code.error };
        }
        const shortName = reviewShortName(rawShortName, { others: rows });
        if (shortName.error) {
          return { error: shortName.error };
        }
        const kind = reviewType(rawType);
        if (kind.error || kind.kind === null) {
          return { error: kind.error };
        }
        const last = await tx.therapy.aggregate({ _max: { sortOrder: true } });
        const created = await tx.therapy.create({
          data: {
            name: name.name,
            code: code.code,
            shortName: shortName.shortName,
            kind: kind.kind,
            takesGoals,
            sortOrder: (last._max.sortOrder ?? 0) + 10,
          },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "therapy.create",
          entityType: "Therapy",
          entityId: created.id,
          after: {
            name: name.name,
            code: code.code,
            shortName: shortName.shortName,
            kind: kind.kind,
            takesGoals,
            active: true,
          },
        });
        return { notice: `Added ${name.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function updateTherapy(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const rawName = formText(formData, "name");
  const rawCode = formText(formData, "code");
  const rawShortName = formText(formData, "shortName");
  const rawType = formText(formData, "kind");
  const takesGoals = formChecked(formData, "takesGoals");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const rows = await tx.therapy.findMany({
          select: { id: true, name: true, code: true, shortName: true, kind: true, takesGoals: true, isOther: true },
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
        const shortName = reviewShortName(rawShortName, { others: rows, selfId: id });
        if (shortName.error) {
          return { error: shortName.error };
        }
        const kind = reviewType(rawType);
        if (kind.error || kind.kind === null) {
          return { error: kind.error };
        }
        await tx.therapy.update({
          where: { id },
          data: {
            name: name.name,
            code: code.code,
            shortName: shortName.shortName,
            kind: kind.kind,
            takesGoals,
          },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "therapy.update",
          entityType: "Therapy",
          entityId: id,
          before: {
            name: target.name,
            code: target.code,
            shortName: target.shortName,
            kind: target.kind,
            takesGoals: target.takesGoals,
          },
          after: {
            name: name.name,
            code: code.code,
            shortName: shortName.shortName,
            kind: kind.kind,
            takesGoals,
          },
        });
        return { notice: `Saved ${name.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function setTherapyActive(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");
  const active = formText(formData, "active") === "true";

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.therapy.findUnique({ where: { id } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const state = catalogueRowState({
          isOther: target.isOther,
          active: target.active,
          inUse: await countChildrenUsingTherapy(tx, id),
          noun: NOUN,
        });
        if (!state.canToggle) {
          return { error: state.toggleReason };
        }
        await tx.therapy.update({ where: { id }, data: { active } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: active ? "therapy.activate" : "therapy.deactivate",
          entityType: "Therapy",
          entityId: id,
          before: { active: target.active },
          after: { active },
        });
        return { notice: active ? `${target.name} is active.` : `${target.name} is deactivated.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}

export async function deleteTherapy(formData: FormData): Promise<void> {
  const actor = await requireRole(["ADMIN"]);
  const id = formText(formData, "id");

  await finishWrite(
    BASE,
    () =>
      prisma.$transaction(async (tx): Promise<WriteResult> => {
        const target = await tx.therapy.findUnique({ where: { id } });
        if (!target) {
          return { error: NOT_FOUND };
        }
        const state = catalogueRowState({
          isOther: target.isOther,
          active: target.active,
          inUse: await countChildrenUsingTherapy(tx, id),
          noun: NOUN,
        });
        if (!state.canDelete) {
          return { error: state.deleteReason };
        }
        const qualified = await tx.therapistTherapy.count({ where: { therapyId: id } });
        const blocked = therapistDeleteReason(qualified);
        if (blocked) {
          return { error: blocked };
        }
        await tx.therapy.delete({ where: { id } });
        await writeAudit(tx, {
          actorId: actor.id,
          action: "therapy.delete",
          entityType: "Therapy",
          entityId: id,
          before: {
            name: target.name,
            code: target.code,
            shortName: target.shortName,
            kind: target.kind,
            takesGoals: target.takesGoals,
            active: target.active,
          },
        });
        return { notice: `Deleted ${target.name}.` };
      }, SERIALIZABLE),
    DUPLICATE,
  );
}
