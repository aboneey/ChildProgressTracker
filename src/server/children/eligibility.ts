// Rules for the therapies a child is enrolled for, and for the therapist chosen to work on each
// one. No database or framework imports, so every rule can be tested on its own.

export type TherapyChoice = {
  id: string;
  name: string;
  active: boolean;
  isOther: boolean;
};

// One therapist working with the child for one therapy.
export type Pairing = { therapyId: string; userId: string };

export type TherapistPerson = {
  name: string;
  active: boolean;
  /** A therapist works in one branch. Null for anyone without a branch. */
  branchId: string | null;
  therapyIds: readonly string[];
};

// Structured, so no pair of ids can produce the same key.
export function pairingKey(pairing: Pairing): string {
  return JSON.stringify([pairing.therapyId, pairing.userId]);
}

// A therapy can be newly chosen only while it is active. A therapy the child is already
// enrolled for is kept, so an administrator can still see it and remove it. The built-in
// "Others / specify" row is not offered here, so choosing it is refused like any unknown id.
export function reviewEnrollments(
  selectedIds: readonly string[],
  therapies: readonly TherapyChoice[],
  currentIds: readonly string[],
): { error: string; therapyIds: string[] } {
  const wanted = [...new Set(selectedIds.map((id) => id.trim()).filter(Boolean))];
  const known = new Map(
    therapies.filter((therapy) => !therapy.isOther).map((therapy) => [therapy.id, therapy]),
  );
  const current = new Set(currentIds);

  for (const id of wanted) {
    const therapy = known.get(id);
    if (!therapy) {
      return { error: "Choose therapies from the list.", therapyIds: [] };
    }
    if (!therapy.active && !current.has(id)) {
      return { error: `${therapy.name} is deactivated. Choose other therapies.`, therapyIds: [] };
    }
  }
  return { error: "", therapyIds: wanted };
}

// Checks the therapist chosen for each therapy.
//  - The therapy must be one the child is enrolled for.
//  - A pairing that already exists is kept without a new check, so editing never removes a
//    therapist silently, even if their qualification has since changed.
//  - A new pairing needs an active therapist qualified for that therapy.
export function reviewPairings(input: {
  pairings: readonly Pairing[];
  childBranchId: string;
  enrolledTherapyIds: readonly string[];
  savedPairings: readonly Pairing[];
  therapyNames: ReadonlyMap<string, string>;
  people: ReadonlyMap<string, TherapistPerson>;
}): { error: string; pairings: Pairing[] } {
  const enrolled = new Set(input.enrolledTherapyIds);
  const saved = new Set(input.savedPairings.map(pairingKey));
  const seen = new Set<string>();
  const pairings: Pairing[] = [];

  for (const pairing of input.pairings) {
    const key = pairingKey(pairing);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const therapyName = input.therapyNames.get(pairing.therapyId) ?? "this therapy";
    if (!enrolled.has(pairing.therapyId)) {
      return {
        error: `A therapist was chosen for ${therapyName}, but the child is not enrolled for it. Untick it or remove its therapist.`,
        pairings: [],
      };
    }

    const person = input.people.get(pairing.userId);
    if (!person) {
      return { error: "Choose therapists from the center accounts.", pairings: [] };
    }
    if (!saved.has(key)) {
      if (!person.active) {
        return { error: `${person.name} is deactivated. Choose another therapist.`, pairings: [] };
      }
      if (person.branchId !== input.childBranchId) {
        return { error: `${person.name} works in another branch, so cannot be assigned to this child.`, pairings: [] };
      }
      if (!person.therapyIds.includes(pairing.therapyId)) {
        return { error: `${person.name} is not qualified for ${therapyName}.`, pairings: [] };
      }
    }
    pairings.push({ therapyId: pairing.therapyId, userId: pairing.userId });
  }
  return { error: "", pairings };
}

// Therapists to offer beside one therapy: those qualified for it, plus anyone already paired
// with it (even if no longer qualified, so they stay visible until removed).
export function therapistsForTherapy<T extends { id: string; therapyIds: readonly string[] }>(
  therapists: readonly T[],
  therapyId: string,
  pairedUserIds: readonly string[],
): (T & { qualified: boolean })[] {
  const paired = new Set(pairedUserIds);
  return therapists
    .filter((person) => paired.has(person.id) || person.therapyIds.includes(therapyId))
    .map((person) => ({ ...person, qualified: person.therapyIds.includes(therapyId) }));
}

// The therapists who work with the child at all. Access to the child is granted to exactly
// these people, so it is derived from the pairings rather than chosen separately.
export function assignedUserIds(pairings: readonly Pairing[]): string[] {
  return [...new Set(pairings.map((pairing) => pairing.userId))];
}

// Therapists still attached to the child but not paired with any therapy. They lose access on
// the next save unless they are paired, so the form warns about them.
export function unpairedUserIds(assignedIds: readonly string[], pairings: readonly Pairing[]): string[] {
  const paired = new Set(pairings.map((pairing) => pairing.userId));
  return assignedIds.filter((id) => !paired.has(id));
}
