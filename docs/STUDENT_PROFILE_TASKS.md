# Student Profile, Diagnosis & Therapy Catalogues — Analysis and Task List

Source: `docs/PDF Reader_STUDENT PROFORMA.docx` (Evolution Child Development Center, Special School and Vocational Training Center — a unit of Evolution Educational and Rehabilitation Society).

Builds on `docs/IMPLEMENTATION_PLAN.md`. This work is **Phase 0 / Phase 0.5**: it must land before goals, plans and monthly reports, because goals attach to a child's *enrolled therapies*.

---

## 1. What the proforma tells us (and what it changes)

1. **Multi-branch organisation.** `Branch: Attapur / Shamshabad`. BRD said "single center"; this is one organisation with **at least two branches**. A `Branch` dimension is needed now (cheap to add early, painful later). Decision on whether users are branch-scoped is in §7.
2. **The "therapy" list is broader than the 5 disciplines** from the earlier requirement. It mixes clinical therapies and educational/vocational programmes:

   | Proforma "Enrolled for" | Earlier plan discipline | Note |
   |---|---|---|
   | Physiotherapy | PHYSIO | direct match |
   | Occupational therapy | OT | direct match |
   | Behaviour Therapy | BEHAVIOR | direct match |
   | Speech therapy | SPEECH | direct match |
   | Remedial teaching | IEP/Academics | likely same bucket — confirm |
   | **Autism therapy** | — | **new**, no earlier discipline |
   | **ADL training** | — | **new** (activities of daily living) |
   | **Special school** | — | a **programme/placement**, not a therapy |
   | **Vocational training** | — | a **programme**, not a therapy |
   | Others / specify | — | free text |

   **Architectural consequence:** the earlier plan's fixed `Discipline` table should become the admin-managed **`Therapy` catalogue** (this request #3). Goals, sessions, and therapist assignments reference `Therapy`. A flag `isProgramme` / `kind` (THERAPY vs PROGRAMME) lets "Special school" and "Vocational training" be enrolled but optionally excluded from goal/session planning.
3. **Diagnoses are a many-to-many, admin-managed list** with an "Others / specify" escape hatch (free-text per child). The "Comorbidities" entry in the list is semantically a *category*, not a diagnosis — flag for the center (§7).
4. **The proforma "Status" and "Branch" are profile fields** and the current `Child.status` already covers Active/Inactive.

---

## 2. Task 1 — Child/Student details to be created

### 2.1 Field mapping: proforma → current model

| Proforma field | Exists today? | Action | Proposed column / type | Required? | Notes |
|---|---|---|---|---|---|
| Status (Active/Inactive) | Yes — `Child.status` | none | `ChildStatus` | yes | already built; retention flag stays |
| Branch (Attapur / Shamshabad) | No | **add** | `branchId` → `Branch` | yes | admin-managed list (2 seeded) |
| Name | Yes — `Child.name` | none | `String` (≤80) | yes | |
| Admission no | Partly — `Child.code` ("Child ID") | **relabel + decide** | `code` (unique) | yes | Treat `code` **as** admission no. Confirm format & whether unique per branch or globally (§7) |
| Date of admission | Yes — `Child.enrolledOn` | relabel | `Date` | yes | UI label "Date of admission" |
| Date of birth | Yes | none | `Date` | yes | |
| Father name | No | **add** | `fatherName String?` | optional | |
| Mother name | No | **add** | `motherName String?` | optional | at least one parent/guardian name recommended (validation rule) |
| Address | No | **add** | `address String?` (multiline ≤500) | optional | |
| Contact number | No | **add** | `contactNumber String?` | **yes** (recommended) | normalise/validate Indian mobile (10 digits, optional +91); consider a second/alternate number |
| UDID number | No | **add** | `udidNumber String?` | optional | Unique Disability ID. Format to be confirmed with the centre: the sample on the intake mockup is 17 characters (`TS141022022004819`), so the 18-character pattern proposed earlier was not verified and is withdrawn (decision D5 in `UI_IMPLEMENTATION_TASKS.md`). Validate loosely + warn, don't block (card may be pending). Treat as **sensitive** — see §2.3 |
| Medical diagnosis (multi) | No | **add** | `ChildDiagnosis` join + `otherDiagnosisText String?` | optional | Task 2 & 4 |
| Enrolled for (multi) | No | **add** | `ChildTherapyEnrollment` join + `otherTherapyText String?` | optional | Task 3 & 4 |

> No existing field needs removing. Existing fields not in the proforma (`specialistId`, `ChildAssignment`, `retained`) are still needed for access control and retention (BRD FR-02, §9).

### 2.2 Proposed Prisma changes

```prisma
model Branch {
  id        String   @id @default(cuid())
  name      String   @unique        // "Attapur", "Shamshabad"
  active    Boolean  @default(true)
  sortOrder Int      @default(0)
  children  Child[]
}

model Child {
  // existing fields …
  branchId       String
  branch         Branch   @relation(fields: [branchId], references: [id], onDelete: Restrict)
  fatherName     String?
  motherName     String?
  address        String?
  contactNumber  String?
  udidNumber     String?
  otherDiagnosis String?          // free text when "Others / specify" is ticked
  otherTherapy   String?          // free text when "Others / specify" is ticked
  diagnoses      ChildDiagnosis[]
  therapies      ChildTherapyEnrollment[]

  @@index([branchId])
}
```

### 2.3 Privacy & validation considerations

- **New data is more sensitive** than today's (parent names, address, phone, UDID, diagnosis). BRD §9 / NFR-07 / India DPDP Act (children's data) apply.
  - Restrict visibility: **Therapists** see diagnosis + therapies but *not necessarily* address / phone / UDID. Define per-field visibility by role (§7 decision). Default proposal: Admin & Specialist see everything; Therapist sees name, DOB, diagnosis, therapies only.
  - Audit every **view of the guardian contact block** is overkill; audit **edits** (Phase 0 audit log).
  - Do not include parent names, address, phone or UDID in any AI payload (NFR-08).
  - Consider encrypting `udidNumber`, `contactNumber`, `address` at rest (app-level or pgcrypto) — decide with the center.
- **Validation (pure functions in `profile.ts`, with tests):** contact number format; UDID format (warn); max lengths; at least one of father/mother name; admission no. pattern (existing `CODE` regex is `^[A-Z0-9][A-Z0-9-]{1,19}$` — **real admission numbers may contain `/`**, e.g. `ATP/2024/015`; widen the pattern once the center confirms).

---

## 3. Task 2 — Medical Diagnosis catalogue (admin Add / Edit / Delete)

### 3.1 Data model

```prisma
model Diagnosis {
  id        String   @id @default(cuid())
  code      String?  @unique         // short form shown in lists: "ASD", "CP", "GDD"
  name      String   @unique         // "Autism Spectrum Disorder"
  active    Boolean  @default(true)  // soft-retire
  sortOrder Int      @default(0)
  isOther   Boolean  @default(false) // the "Others / specify" sentinel row (system, not deletable)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  children  ChildDiagnosis[]
}

model ChildDiagnosis {
  childId     String
  diagnosisId String
  child       Child     @relation(fields: [childId], references: [id], onDelete: Cascade)
  diagnosis   Diagnosis @relation(fields: [diagnosisId], references: [id], onDelete: Restrict)
  addedAt     DateTime  @default(now())
  addedById   String?

  @@id([childId, diagnosisId])
  @@index([diagnosisId])
}
```

**Seed values (from the proforma):** GDD, CP, Motor delay, NDD, ASD, ADHD, ID, SLC Deficits, Visual deficit, Hearing deficit, Cognitive delays, Learning difficulties, SLD, Comorbidities, Genetic disorder, plus the system **Others / specify** row.

> Abbreviations need the center to supply full names (e.g. GDD = Global Developmental Delay, NDD = Neurodevelopmental Disorder, SLD = Specific Learning Disability, ID = Intellectual Disability; **"SLC Deficits" is unclear** — probably Speech-Language-Communication — confirm). Store `code` (abbreviation) + `name` (full) so reports read well.

### 3.2 Delete semantics (important)

"Delete" must not break historical child records or reports:

| Situation | Behaviour |
|---|---|
| Diagnosis **never used** by any child | **Hard delete** allowed |
| Diagnosis **used** by ≥1 child | Hard delete **blocked** (FK `Restrict`); UI offers **Deactivate** (hidden from new selections, still shown on existing children, marked "retired") and shows "used by N children" |
| Edit name of a used diagnosis | Allowed; applies everywhere (it is a label, not a clinical snapshot). If the center wants historic reports frozen, reports already snapshot text (plan D5) |
| "Others / specify" row | Not editable/deletable (system row) |

All create/edit/deactivate/delete actions **audited**.

### 3.3 Admin UI

`/admin/diagnoses` — list (code, name, status, #children, sort order), add form, inline edit, reorder, deactivate/reactivate, delete (only when unused, with confirm). Same pattern as `/admin/users`.

---

## 4. Task 3 — Therapy catalogue (admin Add / Edit / Delete)

### 4.1 Data model

```prisma
enum TherapyKind {
  THERAPY      // PT, OT, Speech, Behaviour, Autism therapy …
  EDUCATION    // Remedial teaching, Special school
  TRAINING     // ADL training, Vocational training
  OTHER        // system "Others / specify"
}

model Therapy {
  id              String      @id @default(cuid())
  code            String?     @unique       // "PT", "OT", "SPEECH"
  name            String      @unique       // "Physiotherapy"
  kind            TherapyKind @default(THERAPY)
  takesGoals      Boolean     @default(true) // participates in goals/sessions/monthly plan (called `plansGoals` in earlier drafts of this document)
  active          Boolean     @default(true)
  sortOrder       Int         @default(0)
  isOther         Boolean     @default(false)
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  enrollments     ChildTherapyEnrollment[]
  // later: goalTemplates, therapist assignments, plan sessions
}
```

`takesGoals` is the important design lever: **Special school** and **Vocational training** can be recorded as enrolments on the proforma without forcing them into the monthly goal/session machinery, while PT/OT/Speech/Behaviour/Remedial/Autism/ADL do.

**Seed (from the proforma):** Physiotherapy, Occupational therapy, Behaviour Therapy, Speech therapy, Autism therapy, Remedial teaching, ADL training, Special school, Vocational training, plus system **Others / specify**.

### 4.2 Delete semantics

Same rules as diagnoses, with an extra guard: a therapy that has **goals, sessions, therapist assignments or plans** attached can only be **deactivated**, never deleted. Surface the usage counts in the admin UI.

### 4.3 Admin UI

`/admin/therapies` — list (name, kind, plans-goals toggle, status, #children enrolled), add/edit/reorder/deactivate/delete. Add both pages to the Admin nav and dashboard menu.

---

## 5. Task 4 — Associating multiple diagnoses and therapies with a child

### 5.1 Join model

```prisma
model ChildTherapyEnrollment {
  childId     String
  therapyId   String
  child       Child   @relation(fields: [childId], references: [id], onDelete: Cascade)
  therapy     Therapy @relation(fields: [therapyId], references: [id], onDelete: Restrict)
  startedOn   DateTime? @db.Date
  endedOn     DateTime? @db.Date    // supports "stopped speech therapy in June"
  enrolledAt  DateTime  @default(now())

  @@id([childId, therapyId])
  @@index([therapyId])
}
```

Why dates on enrolment: children join/leave therapies mid-year and the monthly cycle (earlier plan) needs "which therapies was this child enrolled in **during month M**". Cheap to add now.

### 5.2 Behaviour rules

- Child form: **multi-select checklists** (touch-friendly checkbox groups, mirroring the existing therapist checklist), one for diagnoses and one for therapies. Inactive catalogue items are hidden unless already selected on this child.
- Selecting **Others / specify** reveals a free-text box; server rejects "Others" with empty text, and discards the text if "Others" is not selected.
- Save is **replace-set inside one transaction** (same pattern as `saveChild` for assignments), plus audit entry capturing the added/removed items.
- **Link to assignment:** each therapy a child is enrolled in with `takesGoals = true` needs ≥1 assigned therapist *for that therapy*. This is the bridge to the earlier plan's `ChildTherapist(childId, userId, therapyId)`. Show an admin warning on the child page: "Speech therapy — no therapist assigned".
- Child detail page shows diagnosis chips and enrolled therapies (with assigned therapist per therapy once the bridge exists).
- List page: add **filters** by branch, diagnosis, and therapy; show branch and therapy chips on each row.

---

## 6. Task list

Legend: **S** ≤ 0.5 day, **M** 1–2 days, **L** 3+ days. ⛔ = needs a center decision first (see §7).

### A. Foundations (do first)

| # | Task | Size | Depends |
|---|---|---|---|
| A1 | ✅ **Done.** `git init` on branch `main`, `.gitignore` covers `.env`, `.preview/` and Word lock files, baseline commit made. Not yet pushed to GitHub | S | — |
| A2 | ✅ **Done.** Append-only **`AuditLog`** model (migration `20261209090000_audit_log`; a trigger refuses UPDATE and DELETE) + `server/audit/log.ts` helper (`writeAudit(tx, entry)`, with `actorId, action, entityType, entityId, childId, before/after`). Sensitive fields (UDID, contact number, address, password hash) are replaced with `[redacted]` before writing. Not wired into any action yet (A3) | M | A1 |
| A3 | ✅ **Done.** `saveChild` writes `child.create` / `child.update` with before and after values (`children/audit.ts`), inside its transaction. Account actions write `user.create`, `user.activate` / `user.deactivate`, `user.update` (role or branch), `user.password.temporary` and `user.password.change` (self-service), each in a transaction that now wraps the change. No account or child write happens outside a transaction. Verified by structural tests and by a check against Postgres (a failed transaction rolls back its change and its entry; sensitive values are stored as `[redacted]`). The catalogue screens (branches, diagnoses, therapies, therapy goals) write `<noun>.create`, `.update`, `.activate` / `.deactivate` and `.delete` entries in the same way (entity types `Branch`, `Diagnosis`, `Therapy`, `TherapyGoal`) | S | A2 |
| A4 | Extend `npm test` glob to include new server folders (`src/server/**/*.test.ts`) | S | — |

### B. Branch

| # | Task | Size | Depends |
|---|---|---|---|
| B1 | ✅ **Done.** Prisma: `Branch` model; migration `20261129200000_catalogues`; seed **Attapur** & **Shamshabad** (`prisma/catalogue-data.ts`, `prisma/seed-catalogues.ts`) | S | A1 |
| B2 | ✅ **Done.** `Child.branchId` is required. Migration `20261203090000_child_branch` assigns existing children to Attapur (Asha Rao and Rohan Das, both to be checked). The foreign key is `ON DELETE RESTRICT`, so the database refuses to delete a branch in use (verified against the local database). `countChildrenInBranch` counts real children. The child form requires a branch; the children list filters by branch and shows it on each row. Branch access scoping (B4) is not done, so every user still sees all branches' children as before | S | B1 |
| B3 | ✅ **Done.** Admin screen `/admin/branches`: **add, rename, deactivate/activate, delete** (delete only when no child belongs to the branch; the last active branch can be neither deactivated nor deleted). Administrator-only on the layout, the page and every action. Rules in `src/server/branches/rules.ts`; tests in `src/server/branches/*.test.ts`. See §6.1 | S | B1 |
| B4 | ⛔ Decide & implement **branch scoping of users** (see §7-3): either none, or `User.branchId`/`UserBranch` + `childScope` filter + tests | M | B2 |

#### 6.1 Branch screen: what was built (B3)

| Behaviour | Rule |
|---|---|
| Add | Name required, 1–60 characters after trimming and collapsing spaces; unique ignoring case. New branch is placed last (`sortOrder` = highest + 10) |
| Rename | Same checks; a branch may keep its own name or change only its capitalisation |
| Deactivate / activate | Allowed, except the **last active branch** cannot be deactivated. A branch with children can be deactivated |
| Delete | Only when **no child belongs to it** and it is not the only active branch; otherwise the message says to deactivate instead. Delete sits behind a "Delete this branch" disclosure so it is a deliberate second step |
| Who can use it | Signed-in **administrators only**. A signed-out visitor goes to `/login`; a Therapist or Child Specialist goes to `/forbidden`. This is enforced three times: `admin/layout.tsx`, the page, and the first line of each server action (server actions are separate endpoints and are callable without loading the page, so the layout alone is not enough) |
| Concurrent admins | Each write runs in one serializable transaction, so two administrators cannot together deactivate the last two branches. A clash on name or a conflicting write shows a plain message asking to try again |
| Database backstops | Unique index on `lower(name)` and a `CHECK` that names are not blank or padded (in the migration). When B2 lands, the foreign key's `RESTRICT` will refuse deleting a branch that children use even if application code were wrong |
| Discoverability | "Branches" in the administrator navigation and on the administrator dashboard |

**Known limits (deliberate):** no reorder control (list is ordered by `sortOrder` then name); no audit entry yet (the audit log is task A2 and branch changes should be wired into it then); the "children in this branch" count shows 0 until B2.

### C. Student profile fields (Task 1)

| # | Task | Size | Depends |
|---|---|---|---|
| C1 | Prisma + migration: add `fatherName, motherName, address, contactNumber, udidNumber, otherDiagnosis, otherTherapy` to `Child` | S | B2 |
| C2 | Extend `ChildDraft/ChildInput` and `reviewChildDraft` in `profile.ts`: new fields, trimming, length limits, phone normalisation, UDID format (warn), "at least one parent name" | M | C1 |
| C3 | ⛔ Widen admission-no. pattern (allow `/`), relabel UI "Child ID" → **"Admission no."**, "Enrollment date" → **"Date of admission"** (confirm uniqueness scope) | S | — |
| C4 | Unit tests (`profile.test.ts`) for all new validation + edge cases | M | C2 |
| C5 | Update `child-form.tsx`: Branch select, parent names, address (textarea), contact, UDID; keep mobile layout; update `formKey` and `new/page.tsx` initial state | M | C2 |
| C6 | Update `saveChild` action: persist new fields, validate branch is active, audit | S | C2, A2 |
| C7 | Update child detail page `facts` panel to show new fields, with **role-based field visibility** (hide guardian contact + UDID from therapists) ⛔ | M | C1, §7-2 |
| C8 | ✅ **Done.** List page and `/api/children` show each child's branch; the search form has a Branch filter; `listFilters` takes the branch | S | B2 |
| C9 | ⛔ Decide on at-rest encryption for UDID/phone/address; implement helper if yes | M | C1 |

### D. Diagnosis catalogue (Task 2)

| # | Task | Size | Depends |
|---|---|---|---|
| D1 | Prisma: `Diagnosis` + `ChildDiagnosis`; migration; seed the 15 proforma values + system "Others" row | S | A1 |
| D2 | `server/diagnoses/` : `rules.ts` (name/code validation, uniqueness, protect system row, delete-vs-deactivate decision) **+ tests** | M | D1 |
| D3 | `server/diagnoses/actions.ts`: create, update, reorder, deactivate/reactivate, delete (admin only, audited, transactional usage check) | M | D2, A2 |
| D4 | ✅ **Done.** Admin page `/admin/diagnoses`: table with Add new, Edit, Activate/Deactivate and Delete per row; built-in Others row protected. Shared table and dialog components (`src/components/admin/`). Usage count is 0 until F4 | M | D3 |
| D5 | Add "Diagnoses" to Admin nav (`app-shell.tsx`) and dashboard menu (`(portal)/page.tsx`); ensure `admin/layout.tsx` guards role | S | D4 |

### E. Therapy catalogue (Task 3)

| # | Task | Size | Depends |
|---|---|---|---|
| E1 | Prisma: `TherapyKind` enum, `Therapy`, `ChildTherapyEnrollment`; migration; seed the 9 proforma values + system "Others" row, mark Special school/Vocational as `takesGoals=false` ⛔ | S | A1 |
| E2 | `server/therapies/rules.ts` + tests (validation, `takesGoals` semantics, delete-vs-deactivate, protect system row). **Turning `takesGoals` off is blocked while the therapy has active child goals or library goals** (retire/close them first); turning it on makes the therapy appear in the admin **Goal library** (`THERAPY_GOALS_TASKS.md` group H) | M | E1 |
| E3 | `server/therapies/actions.ts`: create, update, reorder, deactivate/reactivate, delete (admin only, audited, usage check incl. future goals/sessions hook) | M | E2, A2 |
| E4 | ✅ **Done.** Admin page `/admin/therapies`: table with type, takes-goals, status and usage; Add new defaults *takes goals* to on. The link to the goal library and the goal count arrive with group H. Usage count is 0 until F3 | M | E3 |
| E5 | Add "Therapies" to Admin nav and dashboard | S | E4 |
| F3 (partial) | ✅ **Done for therapies.** Child form has an "Enrolled for" list of active therapies (plus any the child already has). Stored in `ChildTherapyEnrollment` (migration `20261201090000_child_therapy_enrollments`). The therapy usage count now reads these enrolments, so a therapy with children cannot be deleted. Diagnoses (F4) and the "Others / specify" free text are not built yet. Enrolment dates (F8) are not built yet | M | E3 |
| F7 (partial) | ✅ **Therapist filter done.** The child form offers only therapists qualified for a chosen therapy; the server applies the same rule. Already-assigned therapists are kept until removed. Pairing done: each enrolled therapy has its own therapist choices, stored in `ChildTherapist` (migration `20261202090000_child_therapists`), keyed by child, therapy and therapist, with a composite foreign key to the enrolment. `ChildAssignment` is derived from these pairings when a child is saved, so access checks are unchanged. Still open: enrolment dates (F8) and diagnoses (F4) | L | F3 |
| E7 | ⚠️ **Partly reverted.** The qualification list is still stored in `TherapistTherapy` (migration `20261130100000_therapist_therapies`), separate from the per-child `ChildAssignment`, and a therapy with qualified therapists still cannot be deleted. The Therapies screen no longer shows or edits therapists (removed on request). **No screen manages qualifications now**, so the child form's therapist list will be empty until one is added. Where it should be managed is an open decision | M | E3, F7 |
| E6 | ~~Map the 5 disciplines in `IMPLEMENTATION_PLAN.md` onto this catalogue~~ **Done in plan revision 2**: `Discipline` is replaced by `Therapy` throughout. Remaining: confirm *Remedial teaching* ≡ *IEP/Academics* with the center (§7-5) | S | E1 |

### F. Associating diagnoses & therapies with a child (Task 4)

| # | Task | Size | Depends |
|---|---|---|---|
| F1 | Extend `ChildDraft/ChildInput` with `diagnosisIds[]`, `therapyIds[]`, `otherDiagnosis`, `otherTherapy`; rules: ids must be active (or already selected), "Others" requires text, dedupe, cap counts | M | C2, D1, E1 |
| F2 | Tests for F1 (others-with-empty-text, retired item kept on existing child, duplicate ids, unknown id) | M | F1 |
| F3 | `saveChild`: replace-set diagnoses and therapy enrolments in the same transaction; audit added/removed; server re-validates ids against DB | M | F1, A2 |
| F4 | `child-form.tsx`: two multi-select checkbox groups with "Others / specify" reveal; preserve selection on validation error; `assignmentChoices`-style query for active catalogue items (+ already-selected inactive ones) | M | F3, D1, E1 |
| F5 | Child detail page: show diagnosis chips + enrolled therapies (+ "no therapist assigned for X" warning for `takesGoals` therapies) | S | F3 |
| F6 | Children list: show therapy/diagnosis summary, add **filter by diagnosis and therapy** (`listFilters`, `listChildren`, `/api/children`) | M | F3 |
| F7 | Therapist-per-therapy assignment: change `ChildAssignment` → `(childId, userId, therapyId)` **or** add a new `ChildTherapist` table; migrate existing rows (therapyId nullable initially); update `childScope`/`canViewChild` + tests; update form to pick therapist per enrolled therapy ⛔ | L | F3, E1 |
| F8 | Optional enrolment dates (`startedOn`/`endedOn`) UI on the child page | S | F3 |

### G. Cross-cutting

| # | Task | Size | Depends |
|---|---|---|---|
| G1 | Update `seed.ts`: idempotent upserts for branches, diagnoses, therapies (safe to re-run on every container start, as `entrypoint.sh` does) | S | B1, D1, E1 |
| G2 | Data migration for existing children: default branch, empty diagnoses/therapies; admin follow-up list "children missing branch/diagnosis/therapy" | S | B2, F3 |
| G3 | Authorization tests: non-admin cannot reach `/admin/*` or call catalogue actions; therapist cannot see restricted fields | M | C7, D3, E3 |
| G4 | Service-worker/PWA check: new admin pages are not cached (already network-only for pages — verify) | S | — |
| G5 | Bulk **import** of existing students from the center's Excel/paper register (CSV with branch, admission no., diagnoses, therapies) with preview + duplicate detection | L | F3 |
| G6 | README / `docs` update: new data model, seed behaviour, admin guides | S | all |
| G7 | UAT script with the center: enrol 3 sample students per branch end-to-end | S | all |

### Suggested build order

```mermaid
flowchart LR
    A[A: git, audit, tests glob] --> B[B: Branch]
    A --> D[D: Diagnosis catalogue]
    A --> E[E: Therapy catalogue]
    B --> C[C: Profile fields]
    C --> F[F: Associations]
    D --> F
    E --> F
    F --> F7[F7: therapist per therapy]
    F --> G[G: import, UAT]
    F7 --> NEXT[Goals / Plans / Monthly reports]
```

Rough effort: **A 1d · B 1.5–3d · C 4–5d · D 3d · E 3–4d · F 6–8d (F7 included) · G 3–6d ≈ 3–4 weeks** for one developer. D and E can run in parallel with C. This is **Phase 0** of the main plan (`IMPLEMENTATION_PLAN.md`, revision 2, which already uses the `Therapy` catalogue instead of a fixed `Discipline` table). The goal-library work that depends on it is in `THERAPY_GOALS_TASKS.md`.

---

## 7. Decisions needed from the center

1. ⛔ **Full names / definitions** of the abbreviations (GDD, NDD, SLD, ID, **"SLC Deficits"**) and whether **"Comorbidities"** is a real selectable diagnosis or just a note that a child has several.
2. ⛔ **Field visibility by role.** May therapists see parent names, address, phone, UDID, or only diagnosis/therapies? (Drives C7.)
3. ⛔ **Branch scoping.** Are specialists/therapists tied to one branch, or can they work across both? Can a child transfer between branches? Do admins see both branches always?
4. ⛔ **Admission number**: format, uniqueness (global vs per branch), does it include `/` or branch prefix, and is it generated or typed?
5. ⛔ **Programmes vs therapies.** Confirm *Special school* and *Vocational training* are enrolments only (no monthly goals/sessions), and whether *Remedial teaching* = *IEP/Academics* from the earlier requirement; whether *Autism therapy* and *ADL training* need goals and monthly reports.
6. **UDID**: mandatory or optional; stored for display only, or used for reports? (Treat as sensitive.)
7. **Contact numbers**: one or several? Guardian relationship (father/mother/other)? Email?
8. **Diagnosis detail**: is a simple tag enough, or should the child record also hold diagnosis date, diagnosing doctor/hospital, severity, or attached reports? (Currently out of scope; the proforma only lists tags.)
9. **Enrolment history**: do we need start/end dates per therapy and per diagnosis, so month-wise reports reflect who was enrolled when?
10. **Deleting a catalogue item that is in use**: confirm the "deactivate, don't delete" policy in §3.2.
11. **At-rest encryption** and retention for guardian PII under the India DPDP Act (children's data; verifiable guardian consent record may be required).
12. Do you want a **printable Student Proforma PDF** generated from the profile (the form itself looks like a paper document)? Easy to add after F and consistent with the later PDF work.
