// Starting values for the administrator-managed catalogues.
//
// Source: "Student Proforma" supplied by the center. Names are the proforma's own
// wording. Where the proforma gives an abbreviation, it is kept as the `name` and
// the center can expand it later in the admin screens (we do not guess at clinical
// meanings; "SLC Deficits" in particular is unclear).
//
// This file must stay free of imports so the production image, which only copies
// `prisma/`, can run the seed.
//
// `key` is a permanent identifier. Never change a key once released: the seed uses
// it to recognise a row after an administrator has renamed it.

export type BranchSeed = { key: string; name: string };

export type DiagnosisSeed = {
  key: string;
  name: string;
  code?: string;
  isOther?: true;
};

export type TherapySeed = {
  key: string;
  name: string;
  /** Chip label in the children list. The full name is used when this is not given. */
  shortName?: string;
  kind: "THERAPY" | "EDUCATION" | "TRAINING" | "OTHER";
  takesGoals: boolean;
  isOther?: true;
};

export const BRANCHES: readonly BranchSeed[] = [
  { key: "attapur", name: "Attapur" },
  { key: "shamshabad", name: "Shamshabad" },
];

export const DIAGNOSES: readonly DiagnosisSeed[] = [
  { key: "gdd", name: "GDD" },
  { key: "cp", name: "CP" },
  { key: "motor-delay", name: "Motor delay" },
  { key: "ndd", name: "NDD" },
  { key: "asd", name: "ASD" },
  { key: "adhd", name: "ADHD" },
  { key: "id", name: "ID" },
  { key: "slc-deficits", name: "SLC Deficits" },
  { key: "visual-deficit", name: "Visual deficit" },
  { key: "hearing-deficit", name: "Hearing deficit" },
  { key: "cognitive-delays", name: "Cognitive delays" },
  { key: "learning-difficulties", name: "Learning difficulties" },
  { key: "sld", name: "SLD" },
  { key: "comorbidities", name: "Comorbidities" },
  { key: "genetic-disorder", name: "Genetic disorder" },
  { key: "other", name: "Others / specify", isOther: true },
];

// "Takes goals" is on for the therapies and the remedial/ADL programmes the center
// plans monthly goals for. It is off for the special school and vocational training,
// which are placements. This is a proposal for the center to confirm and an
// administrator can change it at any time.
export const THERAPIES: readonly TherapySeed[] = [
  { key: "physiotherapy", name: "Physiotherapy", kind: "THERAPY", takesGoals: true },
  { key: "occupational-therapy", name: "Occupational therapy", shortName: "OT", kind: "THERAPY", takesGoals: true },
  { key: "behaviour-therapy", name: "Behaviour Therapy", shortName: "Behaviour", kind: "THERAPY", takesGoals: true },
  { key: "speech-therapy", name: "Speech therapy", shortName: "Speech", kind: "THERAPY", takesGoals: true },
  { key: "autism-therapy", name: "Autism therapy", shortName: "Autism", kind: "THERAPY", takesGoals: true },
  { key: "remedial-teaching", name: "Remedial teaching", kind: "EDUCATION", takesGoals: true },
  { key: "adl-training", name: "ADL training", shortName: "ADL", kind: "TRAINING", takesGoals: true },
  { key: "special-school", name: "Special school", kind: "EDUCATION", takesGoals: false },
  { key: "vocational-training", name: "Vocational training", kind: "TRAINING", takesGoals: false },
  { key: "other", name: "Others / specify", kind: "OTHER", takesGoals: false, isOther: true },
];
