// Rules for the profile and therapy settings: the lead child specialist, and one therapist for each enrolled
// service (decision D3). The pairing rules themselves (branch, qualification, active) are in eligibility.ts.
// No database or framework imports, so every rule can be tested on its own.

import { pairingKey, reviewPairings, type Pairing, type TherapistPerson } from "./eligibility";

export function reviewSettings(input: {
  specialistId: string;
  specialistIds: readonly string[];
  pairings: readonly Pairing[];
  childBranchId: string;
  enrolledTherapyIds: readonly string[];
  savedPairings: readonly Pairing[];
  therapyNames: ReadonlyMap<string, string>;
  people: ReadonlyMap<string, TherapistPerson>;
}): { error: string; pairings: Pairing[] } {
  if (!input.specialistIds.includes(input.specialistId)) {
    return { error: "Choose an active child specialist.", pairings: [] };
  }

  // The same pairing sent twice is one pairing. Two different therapists for one service is refused.
  const unique = [...new Map(input.pairings.map((pairing) => [pairingKey(pairing), pairing])).values()];
  const perTherapy = new Map<string, number>();
  for (const pairing of unique) {
    perTherapy.set(pairing.therapyId, (perTherapy.get(pairing.therapyId) ?? 0) + 1);
  }
  for (const [therapyId, count] of perTherapy) {
    if (count > 1) {
      const name = input.therapyNames.get(therapyId) ?? "this service";
      return { error: `Choose one therapist for ${name}.`, pairings: [] };
    }
  }

  return reviewPairings({
    pairings: unique,
    childBranchId: input.childBranchId,
    enrolledTherapyIds: input.enrolledTherapyIds,
    savedPairings: input.savedPairings,
    therapyNames: input.therapyNames,
    people: input.people,
  });
}
