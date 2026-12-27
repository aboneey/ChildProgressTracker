// Which therapists are qualified to deliver a therapy. An administrator sets this in the therapy's add and edit
// screens. No database or framework imports, so the rule can be tested on its own.
//
// Removing a therapist here does not remove them from a child they already work with: existing pairings are kept
// (see eligibility.ts). It only stops them being chosen for that therapy from now on.

export type TherapistChoice = {
  id: string;
  name: string;
  active: boolean;
  /** Whether the therapist is qualified for this therapy now. */
  qualified: boolean;
};

// The therapists an administrator may choose. A deactivated therapist cannot be newly qualified, but one who is
// already qualified can be kept or removed.
export function reviewQualifications(
  selectedIds: readonly string[],
  therapists: readonly TherapistChoice[],
): { error: string; ids: string[] } {
  const ids = [...new Set(selectedIds.map((id) => id.trim()).filter(Boolean))];
  const known = new Map(therapists.map((person) => [person.id, person]));
  for (const id of ids) {
    const person = known.get(id);
    if (!person) {
      return { error: "Choose therapists from the list.", ids: [] };
    }
    if (!person.active && !person.qualified) {
      return { error: `${person.name} is deactivated, so cannot be newly qualified for this therapy.`, ids: [] };
    }
  }
  return { error: "", ids };
}
