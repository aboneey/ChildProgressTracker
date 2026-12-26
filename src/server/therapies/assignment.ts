// Rules for deleting a therapy that therapists are qualified for. No database or framework
// imports, so the rule can be tested on its own.

// A therapy with qualified therapists cannot be deleted, because the qualifications would be lost.
export function therapistDeleteReason(qualifiedCount: number): string {
  if (qualifiedCount === 0) {
    return "";
  }
  const who = qualifiedCount === 1 ? "1 therapist is" : `${qualifiedCount} therapists are`;
  return `${who} qualified for this therapy. Remove them from the therapy first, or deactivate the therapy instead.`;
}
