import assert from "node:assert/strict";
import test from "node:test";
import { reviewQualifications, type TherapistChoice } from "./qualifications.ts";

const people: TherapistChoice[] = [
  { id: "asha", name: "Asha Rao", active: true, qualified: false },
  { id: "iyer", name: "S. Iyer", active: true, qualified: true },
  { id: "left", name: "Left Staff", active: false, qualified: false },
  { id: "kept", name: "Kept Staff", active: false, qualified: true },
];

test("any active therapist can be chosen, each once", () => {
  assert.deepEqual(reviewQualifications(["asha", "iyer", "asha", " iyer "], people), {
    error: "",
    ids: ["asha", "iyer"],
  });
});

test("no therapist chosen is allowed: the therapy has no qualified therapists", () => {
  assert.deepEqual(reviewQualifications([], people), { error: "", ids: [] });
});

test("a therapist who is not on the list is refused, so only therapist accounts can be chosen", () => {
  assert.equal(reviewQualifications(["admin-1"], people).error, "Choose therapists from the list.");
});

test("a deactivated therapist cannot be newly qualified", () => {
  assert.equal(
    reviewQualifications(["left"], people).error,
    "Left Staff is deactivated, so cannot be newly qualified for this therapy.",
  );
});

test("a deactivated therapist who is already qualified can stay qualified", () => {
  assert.deepEqual(reviewQualifications(["kept"], people), { error: "", ids: ["kept"] });
});
