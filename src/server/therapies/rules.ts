// Rules specific to therapies. The shared rules (names, short forms, built-in rows)
// live in ../catalogues/rules.ts.

import { reviewCode } from "@/server/catalogues/rules";

// The chip label in the children list. It follows the short form's rules (characters, length, no
// clash with another therapy's label), and blank means the full name is shown on the chip.
export function reviewShortName(
  raw: string,
  options: { others: readonly { id: string; shortName: string | null }[]; selfId?: string },
): { error: string; shortName: string | null } {
  const reviewed = reviewCode(raw, {
    others: options.others.map((row) => ({ id: row.id, name: "", code: row.shortName })),
    selfId: options.selfId,
  });
  return { error: reviewed.error, shortName: reviewed.code };
}

// The types an administrator can choose. "Other" is reserved for the built-in
// "Others / specify" row, which cannot be edited, so it is not offered.
export const THERAPY_TYPES = ["THERAPY", "EDUCATION", "TRAINING"] as const;
export type TherapyType = (typeof THERAPY_TYPES)[number];

const TYPE_LABEL: Record<TherapyType | "OTHER", string> = {
  THERAPY: "Therapy",
  EDUCATION: "Education",
  TRAINING: "Training",
  OTHER: "Other",
};

export function therapyTypeLabel(kind: string): string {
  return TYPE_LABEL[kind as TherapyType | "OTHER"] ?? kind;
}

export function reviewType(raw: string): { error: string; kind: TherapyType | null } {
  const match = THERAPY_TYPES.find((kind) => kind === raw);
  if (!match) {
    return { error: "Choose a type: therapy, education or training.", kind: null };
  }
  return { error: "", kind: match };
}
