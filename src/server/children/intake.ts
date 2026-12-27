// Rules for the student proforma (intake sections A to D). No database or framework imports, so every rule
// can be tested on its own.
//
// A draft needs the fields the database requires on every child: admission number, branch, name, date of
// birth, date of admission and lead specialist. A complete record also needs what makes it usable for
// therapy: a parent or guardian name, a mobile number, a diagnosis, and a service.
//
// A UDID is checked for layout only, and a warning never stops a save (the card may be pending).

import { reviewBranchChoice, type BranchChoice } from "./branch";
import { reviewEnrollments, type TherapyChoice } from "./eligibility";
import { reviewChildDraft, type ChildStatus } from "./profile";
import { udidWarning, normalizeUdid } from "./udid";

export const PARENT_NAME_MAX = 80;
export const ADDRESS_MAX = 500;
export const OTHER_TEXT_MAX = 300;

export type IntakeMode = "draft" | "complete";
export type IntakeStatus = "DRAFT" | "COMPLETE";

export type DiagnosisChoice = { id: string; active: boolean; isOther: boolean };

// What the form sends. Everything is text, as it arrives.
export type IntakeDraft = {
  code: string;
  name: string;
  dateOfBirth: string;
  enrolledOn: string;
  status: string;
  retained: boolean;
  specialistId: string;
  branchId: string;
  fatherName: string;
  motherName: string;
  contactNumber: string;
  address: string;
  udidNumber: string;
  diagnosisIds: string[];
  otherDiagnosisText: string;
  therapyIds: string[];
  /** The "Others / specify" service is ticked. Its text box is shown only then. */
  otherServiceChosen: boolean;
  otherServiceText: string;
};

// The checked values. Optional text is null when it is empty.
export type IntakeValue = {
  code: string;
  name: string;
  dateOfBirth: string;
  enrolledOn: string;
  status: ChildStatus;
  retained: boolean;
  specialistId: string;
  branchId: string;
  fatherName: string | null;
  motherName: string | null;
  contactNumber: string | null;
  address: string | null;
  udidNumber: string | null;
  diagnosisIds: string[];
  otherDiagnosisText: string | null;
  therapyIds: string[];
  otherServiceText: string | null;
  intakeStatus: IntakeStatus;
};

export type IntakeCatalogue = {
  branches: readonly BranchChoice[];
  diagnoses: readonly DiagnosisChoice[];
  therapies: readonly TherapyChoice[];
  specialistIds: readonly string[];
  /** The branch and choices the child already has. Empty for a new child. */
  current: {
    branchId: string;
    diagnosisIds: readonly string[];
    therapyIds: readonly string[];
  };
};

export type IntakeReview = { error: string; value: IntakeValue; warnings: string[] };

// A blank proforma: a new admission starts here. Active is the default status, and the child is kept on file.
export function emptyIntakeDraft(lockedSpecialistId = ""): IntakeDraft {
  return {
    code: "",
    name: "",
    dateOfBirth: "",
    enrolledOn: "",
    status: "ACTIVE",
    retained: true,
    specialistId: lockedSpecialistId,
    branchId: "",
    fatherName: "",
    motherName: "",
    contactNumber: "",
    address: "",
    udidNumber: "",
    diagnosisIds: [],
    otherDiagnosisText: "",
    therapyIds: [],
    otherServiceChosen: false,
    otherServiceText: "",
  };
}

// A mobile number: ten digits starting 6 to 9, with an optional +91. Stored as the ten digits.
export function normalizeContact(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, "");
  const local = digits.startsWith("+91") ? digits.slice(3) : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

function optional(raw: string): string | null {
  const value = raw.trim();
  return value === "" ? null : value;
}

function reviewDiagnoses(
  ids: readonly string[],
  catalogue: IntakeCatalogue,
): { error: string; ids: string[] } {
  const wanted = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  const known = new Map(catalogue.diagnoses.map((diagnosis) => [diagnosis.id, diagnosis]));
  const current = new Set(catalogue.current.diagnosisIds);
  for (const id of wanted) {
    const diagnosis = known.get(id);
    if (!diagnosis) {
      return { error: "Choose diagnoses from the list.", ids: [] };
    }
    if (!diagnosis.active && !current.has(id)) {
      return { error: "One of the diagnoses is deactivated. Choose other diagnoses.", ids: [] };
    }
  }
  return { error: "", ids: wanted };
}

function isOtherDiagnosis(ids: readonly string[], catalogue: IntakeCatalogue): boolean {
  return ids.some((id) => catalogue.diagnoses.some((diagnosis) => diagnosis.id === id && diagnosis.isOther));
}

export function reviewIntake(
  draft: IntakeDraft,
  mode: IntakeMode,
  today: string,
  catalogue: IntakeCatalogue,
): IntakeReview {
  const contact = draft.contactNumber.trim() === "" ? null : normalizeContact(draft.contactNumber);
  const udid = normalizeUdid(draft.udidNumber);
  const parents = [draft.fatherName.trim(), draft.motherName.trim()];
  const value: IntakeValue = {
    code: draft.code.trim().toUpperCase(),
    name: draft.name.trim().replace(/\s+/g, " "),
    dateOfBirth: draft.dateOfBirth.trim(),
    enrolledOn: draft.enrolledOn.trim(),
    status: draft.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    retained: draft.retained,
    specialistId: draft.specialistId.trim(),
    branchId: draft.branchId.trim(),
    fatherName: optional(parents[0]),
    motherName: optional(parents[1]),
    contactNumber: contact,
    address: optional(draft.address),
    udidNumber: udid === "" ? null : udid,
    diagnosisIds: [],
    otherDiagnosisText: null,
    therapyIds: [],
    otherServiceText: null,
    intakeStatus: mode === "complete" ? "COMPLETE" : "DRAFT",
  };
  const fail = (error: string): IntakeReview => ({ error, value, warnings: [] });

  // The fields the database needs: the same rules the child form applies.
  const core = reviewChildDraft(
    {
      code: draft.code,
      name: draft.name,
      dateOfBirth: draft.dateOfBirth,
      enrolledOn: draft.enrolledOn,
      status: draft.status,
      retained: draft.retained,
      specialistId: draft.specialistId,
      branchId: draft.branchId,
      therapyIds: [],
    },
    today,
  );
  if (core.error) {
    return fail(core.error);
  }
  if (!catalogue.specialistIds.includes(value.specialistId)) {
    return fail("Choose an active child specialist.");
  }
  const branch = reviewBranchChoice(value.branchId, catalogue.branches, catalogue.current.branchId);
  if (branch.error) {
    return fail(branch.error);
  }
  value.branchId = branch.branchId;

  if (draft.contactNumber.trim() !== "" && contact === null) {
    return fail("Enter a 10-digit mobile number, for example 9876543210.");
  }
  for (const parent of parents) {
    if (parent.length > PARENT_NAME_MAX) {
      return fail(`Use ${PARENT_NAME_MAX} characters or fewer for each parent or guardian name.`);
    }
  }
  if (draft.address.trim().length > ADDRESS_MAX) {
    return fail(`Use ${ADDRESS_MAX} characters or fewer for the address.`);
  }

  const diagnoses = reviewDiagnoses(draft.diagnosisIds, catalogue);
  if (diagnoses.error) {
    return fail(diagnoses.error);
  }
  value.diagnosisIds = diagnoses.ids;
  const otherDiagnosis = isOtherDiagnosis(diagnoses.ids, catalogue);
  if (!otherDiagnosis && draft.otherDiagnosisText.trim() !== "") {
    return fail("Tick Others / specify before writing a diagnosis in the text box.");
  }
  // Kept, possibly empty, whenever Others is ticked, so the tick survives a save.
  value.otherDiagnosisText = otherDiagnosis ? (optional(draft.otherDiagnosisText) ?? "") : null;
  if (value.otherDiagnosisText !== null && value.otherDiagnosisText.length > OTHER_TEXT_MAX) {
    return fail(`Use ${OTHER_TEXT_MAX} characters or fewer for the diagnosis text.`);
  }

  const services = reviewEnrollments(draft.therapyIds, catalogue.therapies, catalogue.current.therapyIds);
  if (services.error) {
    return fail(services.error);
  }
  value.therapyIds = services.therapyIds;
  if (!draft.otherServiceChosen && draft.otherServiceText.trim() !== "") {
    return fail("Tick Others / specify before writing a service in the text box.");
  }
  value.otherServiceText = draft.otherServiceChosen ? (optional(draft.otherServiceText) ?? "") : null;
  if (value.otherServiceText !== null && value.otherServiceText.length > OTHER_TEXT_MAX) {
    return fail(`Use ${OTHER_TEXT_MAX} characters or fewer for the service text.`);
  }

  if (mode === "complete") {
    if (!value.fatherName && !value.motherName) {
      return fail("Enter at least one parent or guardian name.");
    }
    if (value.contactNumber === null) {
      return fail("Enter a 10-digit mobile number for the parent or guardian.");
    }
    if (value.diagnosisIds.length === 0) {
      return fail("Choose at least one diagnosis.");
    }
    if (otherDiagnosis && !value.otherDiagnosisText) {
      return fail("Describe the diagnosis under Others / specify.");
    }
    if (draft.otherServiceChosen && !value.otherServiceText) {
      return fail("Describe the service under Others / specify.");
    }
    if (value.therapyIds.length === 0 && !value.otherServiceText) {
      return fail("Choose at least one enrolled service, or describe one under Others / specify.");
    }
  }

  const warnings: string[] = [];
  if (value.udidNumber !== null) {
    const warning = udidWarning(value.udidNumber, value.dateOfBirth);
    if (warning) {
      warnings.push(warning);
    }
  }
  return { error: "", value, warnings };
}
