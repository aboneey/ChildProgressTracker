# Therapy Goals, Monthly Progress & Plan — Design Adjustments and Task List

Source: `docs/PDF Reader_For all therapy plan goals.docx`.
Builds on `IMPLEMENTATION_PLAN.md` (revision 2) and `STUDENT_PROFILE_TASKS.md`.
This document covers **Phases 1–3** of the plan: goal library, child goals, monthly plan/sessions, month-end progress.

---

## 1. What the document says (verbatim intent)

> *For all therapy plan goals — Progress at the end of month, updated plan for next month.*
> *For goals at the end of month… Add goal, remove goal; update plan.*
> *Progress to be mentioned as … Achieved / Emerging / with support / progress … mention progress as percentage … in 10's: 10%, 20%, 30% … and so on.*

Followed by a **preset goal list for Physiotherapy (20 goals)** and **Occupational Therapy (25 goals)**.

## 2. Design changes this causes

| # | Earlier design (rev 1) | Adjusted design (rev 2) | Why |
|---|---|---|---|
| 1 | Prompt-hierarchy "level of support" (7 levels) + trial accuracy + computed improvement | **Status enum + percent in steps of 10**, one pair per goal per month | The center specified its own scale. Simpler form, no trials data to collect |
| 2 | Fixed `Discipline` table (5 rows) | **`Therapy` catalogue** (admin-managed) + **`GoalCategory`** under each therapy | Proforma lists 9 enrolments; goal lists are naturally clustered |
| 3 | Goal status: ACTIVE / ACHIEVED / DISCONTINUED | **ACTIVE / ACHIEVED / REMOVED** + append-only **`ChildGoalEvent`** (ADDED / REMOVED / ACHIEVED / REOPENED) | "Add goal, remove goal" is a named monthly action; must be auditable and reportable |
| 4 | Grouping by free-form `domain` tag | **Grouping guided by `GoalCategory`**; physio by developmental `sortOrder` | OT list is already clustered by sensory type; physio is an ordered milestone sequence |
| 5 | Goal library "to be supplied" (rev 1) → "idempotent importer is the main path" (rev 2.0) | **Goal library is administrator-managed in the app** (add / edit / retire goals and categories for *any* therapy). The 45 supplied goals are **starter content for two therapies**; an optional bulk import (CSV) exists only as a convenience | The center clarified the two lists were **examples**, not the full library. Admins must be able to build the library for every therapy themselves, with no developer or release involved |
| 6 | Month end = report + plan | **Guided 4-step flow**: report progress → achieve/remove → add goals → build next plan | Mirrors the center's wording one-to-one; stops a plan being built on stale goals |
| 7 | "Missing = not zero" was a general principle | **`percent` nullable; DB `CHECK`; consistency rule** (Achieved ⇔ 100%) | Prevent contradictory or understated reports |

### 2.1 Observations about the supplied list that drive requirements

Verified against the document text:

- **The 45 goals are a sample**, not the full library: 20 Physiotherapy, 25 Occupational Therapy. The center will build the rest (Behaviour, Speech, Autism, Remedial/IEP, ADL, and more Physio/OT goals) **through the admin screen**. The sample is useful for two reasons: it seeds the two therapies so the app is usable on day one, and it shows the *shape* of real goals that the admin UI must handle (ordered sequences, categories, long titles).
- **Physio is an ordered developmental sequence** (head control → rolling → sitting → standing → walking → running/jumping → hand skills). Order is meaningful, so `GoalTemplate.sortOrder` is required, and "Suggest grouping" must keep neighbours together.
- **OT carries its category inside the title text**, inconsistently: "…- Vestibular & proprioceptive SI" (9 goals), "Tactile SI" written four different ways, "Olfactory SI"/"Gustatory SI" with no dash, 7 goals with no marker at all. Categories therefore **cannot be parsed from the text**; they must be assigned by an explicit curated map.
- **Probable duplicates:** #21 *"Strength training weights lift/pull/push"* and #24 *"Weight training-lift, push, pull"* are the same activity; #25 *"Weighted ball play"* is related.
- **Typos:** "Trampolene", "OCCUPATIOANAL", "Monkey bar--", stray spacing and en-dash vs hyphen.
- **Mixed granularity:** *"Auditory SI"* and *"Visual SI"* are categories-as-goals (no activity named); *"Primitive reflex integration"* is a programme, not a single measurable skill. Flag for clinicians — they may want these split or reworded.
- **Some physio items name a category of goals rather than a skill** ("Grasp"). Fine for the library, but the center may want finer wording ("Palmar grasp / Pincer grasp").

---

## 3. Starter categories and goals for Physiotherapy and OT (sample only)

> **Scope note.** The center confirmed the supplied lists are **examples**. The tables below are therefore **optional starter content** (task H10) for two therapies, so the app is not empty on day one. Everything here can be edited, retired or extended by the administrator in the Goal library screen, and every other therapy is built from scratch in the same screen. The category structure is also a useful *pattern* to show administrators: group goals under a few meaningful headings, because categories are what drive the plan builder's "Suggest grouping".

Stored as `GoalCategory` rows. Titles below are the **cleaned** proposals; the original wording is kept in `GoalTemplate.sourceText` for traceability.

### 3.1 Physiotherapy — 20 goals, 5 categories (order preserved)

| Category | Goals (source #) |
|---|---|
| **Early postural control** | Head control (1) · Roll over prone → supine (2) · Roll over supine → prone (3) |
| **Floor mobility & sitting** | Creeping (4) · Crawling (5) · Sit with support (6) · Sit without support (7) |
| **Standing & walking** | Stand with support (8) · Walk with support (9) · Stand alone (10) · Walk alone (11) · Walk upstairs (12) · Walk downstairs (13) |
| **Advanced gross motor** | Run (14) · Jump (15) · Hop (16) · Cycling (17) |
| **Hand function** | Grasp (18) · Object transfer (19) · Pencil grasp (20) |

> "Hand function" overlaps with OT territory; the center may prefer to keep these under Physiotherapy because that is how the document lists them. We follow the document.

### 3.2 Occupational Therapy — 25 goals, 7 categories

| Category | Goals (source #) |
|---|---|
| **Vestibular & proprioceptive SI** | Treadmill walk (1) · Trampoline jumping (2) · Bridge walk (3) · Ladder (4) · Swing (5) · Monkey bar (6) · Wheelbarrow walks (8) · Animal walks / jumps (9) · Rocking (10) |
| **Deep pressure** | Ball and blanket therapy (7) |
| **Tactile SI** | Touch therapy – textures (11) · Massage body – textures (12) · Tactile therapy – dry (13) · Tactile therapy – wet and slimy (14) |
| **Reflex & oro-motor** | Primitive reflex integration (15) · Oro-motor sensory integration (16) |
| **Other sensory (smell, taste, hearing, vision)** | Smell challenge – Olfactory SI (17) · Taste challenge – Gustatory SI (18) · Auditory SI (19) · Visual SI (20) |
| **Strength training** | Strength training – weights lift/pull/push (21) · Weight training – lift, push, pull (24, **duplicate of 21 — merge?**) · Weighted ball play (25) |
| **Motor coordination** | Motor coordination – hopscotch mat / play (22) · Foot dorsiflexion – toe-walking correction (23) |

This yields natural session groupings for the "12 goals → 4 sessions" example: *Vestibular/proprioceptive* · *Tactile* · *Other sensory + reflex/oro-motor* · *Strength + coordination*.

---

## 4. Data model (additions to Phase 0 schema)

```prisma
enum GoalStatus      { ACTIVE ACHIEVED REMOVED }
enum GoalEventType   { ADDED REMOVED ACHIEVED REOPENED }
enum ProgressStatus  { NOT_STARTED WITH_SUPPORT EMERGING IN_PROGRESS ACHIEVED }   // ordinal 0..4 (confirm)

model GoalCategory {
  id        String   @id @default(cuid())
  therapyId String
  therapy   Therapy  @relation(fields: [therapyId], references: [id], onDelete: Restrict)
  name      String
  sortOrder Int      @default(0)
  active    Boolean  @default(true)
  templates GoalTemplate[]
  @@unique([therapyId, name])
}

model GoalTemplate {
  id         String        @id @default(cuid())
  therapyId  String
  therapy    Therapy       @relation(fields: [therapyId], references: [id], onDelete: Restrict)
  categoryId String?
  category   GoalCategory? @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  title      String                       // wording shown in the app (admin-editable)
  titleKey   String                       // normalised title: lower-case, collapsed spaces/punctuation — used for duplicate detection
  description String?                     // optional guidance for therapists (what "achieved" looks like)
  sourceText String?                      // original wording, only for imported goals
  sourceKey  String?       @unique        // stable key ONLY for starter/imported goals, e.g. "physio.sit-with-support"; NULL for goals an admin typed in
  sortOrder  Int           @default(0)    // developmental sequence / display order within the category
  active     Boolean       @default(true) // retire instead of delete once used
  createdById String?                     // admin (or specialist) who added it; NULL for starter content
  createdAt  DateTime      @default(now())
  updatedAt  DateTime      @updatedAt
  childGoals ChildGoal[]
  @@unique([therapyId, titleKey])         // blocks hand-typed duplicates ("Weight training…" vs "Strength training…" is a human call, but exact repeats are rejected)
  @@index([therapyId, categoryId, sortOrder])
}

model ChildGoal {
  id          String       @id @default(cuid())
  childId     String
  child       Child        @relation(fields: [childId], references: [id], onDelete: Cascade)
  templateId  String?
  template    GoalTemplate? @relation(fields: [templateId], references: [id], onDelete: SetNull)
  therapyId   String
  categoryId  String?
  title       String                      // snapshot — survives template edits
  categoryName String?                    // snapshot
  isCustom    Boolean      @default(false) // "blank" goal typed by the specialist
  status      GoalStatus   @default(ACTIVE)
  addedMonth  DateTime     @db.Date
  closedMonth DateTime?    @db.Date
  closedReason String?
  createdById String
  createdAt   DateTime     @default(now())
  events      ChildGoalEvent[]
  progress    GoalMonthlyProgress[]
  @@index([childId, status])
  @@index([childId, therapyId])
}

model ChildGoalEvent {
  id          String        @id @default(cuid())
  childGoalId String
  childGoal   ChildGoal     @relation(fields: [childGoalId], references: [id], onDelete: Cascade)
  cycleId     String?
  type        GoalEventType
  reason      String?
  actorId     String
  at          DateTime      @default(now())
  @@index([childGoalId, at])
}

model GoalMonthlyProgress {
  id          String         @id @default(cuid())
  cycleId     String
  childGoalId String
  childGoal   ChildGoal      @relation(fields: [childGoalId], references: [id], onDelete: Cascade)
  status      ProgressStatus
  percent     Int?           // 0,10,…,100 ; NULL = not reported
  comment     String?
  reportedById String
  reportedAt   DateTime?
  validationStatus String    @default("PENDING") // PENDING | VALIDATED | RETURNED
  validatedById String?
  validatedAt   DateTime?
  @@unique([cycleId, childGoalId])
}
-- raw SQL in migration:
-- ALTER TABLE "GoalMonthlyProgress" ADD CONSTRAINT percent_steps
--   CHECK (percent IS NULL OR (percent BETWEEN 0 AND 100 AND percent % 10 = 0));
-- ALTER TABLE "GoalMonthlyProgress" ADD CONSTRAINT achieved_is_100
--   CHECK ((status = 'ACHIEVED') = (percent = 100) OR percent IS NULL);
```

(Plan/session/cycle tables are unchanged from `IMPLEMENTATION_PLAN.md` §3.2, with `disciplineId` read as `therapyId`.)

### 4.1 Rules (pure functions, unit-tested)

**Progress scale (`progress/scale.ts`)**
- `percent` ∈ {0,10,…,100} or `null`.
- `ACHIEVED` ⇔ `percent = 100`. `NOT_STARTED` ⇒ `percent ∈ {null, 0}`.
- Never coerce `null` to 0 anywhere (averages, deltas, charts).
- Change vs last month = `percent − previousPercent`, `null` if either is `null`.
- Therapy summary = mean of **reported** goals + "reported X of Y".

**Goal lifecycle (`goals/lifecycle.ts`)**

| From → To | Allowed? | Needs |
|---|---|---|
| (none) → ACTIVE (`ADDED`) | yes | preset template **or** custom title (≤120 chars) + therapy; child must be enrolled in that therapy |
| ACTIVE → ACHIEVED | yes | month; last progress should be `ACHIEVED/100%` (warn if not) |
| ACTIVE → REMOVED | yes | **reason required** |
| ACHIEVED / REMOVED → ACTIVE (`REOPENED`) | yes | reason; carried into the open month |
| ACHIEVED ↔ REMOVED | no | reopen first |

Every transition writes a `ChildGoalEvent` and an `AuditLog` row in the same transaction.

**Library management (`goals/library.ts`) — the primary path**
- An administrator can, for **any therapy that takes goals** (`Therapy.takesGoals = true`): add / rename / reorder / retire / reactivate **categories**; add / edit / reorder / move-between-categories / retire / reactivate **goals**.
- **Duplicate guard:** `titleKey` = lower-case, trimmed, punctuation and repeated spaces collapsed. An exact repeat inside a therapy is rejected with a link to the existing goal. A *near* match (same words in a different order, or one title contained in another) is **warned, not blocked**, because the center may legitimately want both.
- **Edit semantics:** editing a goal's title/category changes the library entry only. Goals already assigned to children keep their snapshot (`ChildGoal.title`) so history and approved reports never change. The UI tells the admin: *"Used by 14 children — their existing goals keep the old wording."*
- **Delete semantics:** unused → hard delete allowed; used by any child → **retire only** (hidden from the picker, still shown on children who have it). Same rule as diagnoses/therapies.
- **Moving a goal between categories** is allowed and only affects *future* assignments and the picker.
- **Everything audited** (`AuditLog`: who added/changed/retired what).

**Promote a blank goal into the library**
- A blank/custom goal typed for one child can be **promoted** by an admin: creates a `GoalTemplate` from its title (duplicate guard applies), links the `ChildGoal` to it, and leaves its snapshot unchanged. This is how the library grows naturally from real use.

**Bulk import (`goals/importer.ts`) — optional convenience, not the main path**
- Purpose: load the supplied starter set, and let an admin paste/upload a spreadsheet of goals for a therapy instead of typing 40 rows.
- Input (CSV or JSON): `therapy, category, title, sortOrder?, description?`. Admin uploads in the UI; the same loader seeds the starter files.
- **Dry-run preview first**, always: shows *N to create, N duplicates skipped, N unknown categories (will be created?)*, per row, before anything is written.
- Matching: by `(therapyId, titleKey)`. Existing goals are **never overwritten or deleted** by an import — an import only *adds*. (Removing/renaming is a deliberate admin action in the UI.)
- Starter content carries a `sourceKey` so a developer-shipped starter file can be re-applied safely on every deploy without duplicating entries an admin has since edited.

---

## 5. Task list

Legend: **S** ≤ 0.5 day · **M** 1–2 days · **L** 3+ days · ⛔ needs a center decision (see §6).
Prerequisite for all of Group H onward: **Phase 0** (`STUDENT_PROFILE_TASKS.md` groups A, D, E, F7 — audit log, therapy catalogue, `ChildTherapist`).

### H. Goal library — administrator-managed (the primary path)

The admin builds and maintains the library **in the app, for every therapy**. Starter content and bulk import are secondary (H10–H14).

| # | Task | Size | Depends |
|---|---|---|---|
| H1 | Prisma + migration: `GoalCategory`, `GoalTemplate` (nullable `sourceKey`, `titleKey`, `description`, `createdById`, unique `(therapyId, titleKey)`, indexes) | S | Phase 0 E1 |
| H2 | `goals/title.ts`: `titleKey()` normaliser + **near-duplicate detector** (word-set overlap / containment) **+ tests** (case, spacing, punctuation, "Weight training-lift , push,pull" vs "Strength training weights lift/pull/push" is flagged as *near*, exact repeats are *blocked*) | M | H1 |
| H3 | `goals/rules.ts`: validation (title 3–120 chars, description ≤ 500, category belongs to the same therapy, therapy must have `takesGoals = true`) and delete-vs-retire decision **+ tests** | M | H1 |
| H4 | `goals/library.ts` server actions, **admin-only, audited, transactional**: category add / rename / reorder / retire / reactivate / delete-if-empty; goal add / edit / move category / reorder / retire / reactivate / delete-if-unused; usage counts | L | H2, H3, Phase 0 A2 |
| H5 | **Admin UI `/admin/goal-library`** — step 1 choose a therapy (only those with `takesGoals`), step 2 categories list (add / rename / reorder / retire), step 3 goals within the selected category (add form with title + optional description, inline edit, up/down reorder, move to another category, retire/reactivate, delete if unused). Shows *"used by N children"* and an **empty state** per therapy ("No goals yet — add the first one"). Mobile-usable | L | H4 |
| H6 | **Quick-add**: a single text box that accepts several goals at once (one per line) into the selected category, with a preview showing which lines are new / exact duplicate / near duplicate before saving | M | H4, H5 |
| H7 | **Promote blank goal to library**: from a child's goal (or an admin queue of all blank goals in use, grouped by identical title), create a `GoalTemplate` and link the `ChildGoal` | M | H4, I3 |
| H8 | Nav + dashboard links (Admin → "Goal library"); therapy list on the page shows goal counts and highlights therapies with **zero goals** | S | H5 |
| H9 | Allow the **specialist** to add goals/categories to the library, not only admin (**only if the center confirms — ⛔ §6-6**); implemented as a permission flag so it is a one-line switch, with tests for both settings | S | H4 |

#### H-secondary. Starter content and bulk import (optional convenience)

| # | Task | Size | Depends |
|---|---|---|---|
| H10 | Curate `data/goals/physiotherapy.json` and `data/goals/occupational-therapy.json` from the supplied **sample** using the §3 categories (cleaned titles, `sourceText`, `sourceKey`, `sortOrder`). Marked as *starter content* that the center may freely edit afterwards ⛔ sign-off on wording | M | H1 |
| H11 | `goals/importer.ts`: CSV/JSON → **dry-run preview** → apply; **add-only** (never updates or deletes existing goals), match on `(therapyId, titleKey)`, optionally create missing categories | M | H2, H4 |
| H12 | Admin UI: "Import goals" (upload / paste CSV, downloadable template file, per-row preview with errors, confirm) — reuses H11 | M | H5, H11 |
| H13 | Seed hook: apply the two starter files on first start **only if that therapy has no goals yet**, so a re-deploy never re-adds goals an admin deliberately retired or deleted | S | H10, H11 |
| H14 | Tests: importer dry-run vs apply parity, add-only guarantee, duplicates skipped, starter seed not re-applied after admin edits, unknown category handling | M | H11, H13 |

### I. Child goals (assign preset / blank, achieve, remove, reopen)

| # | Task | Size | Depends |
|---|---|---|---|
| I1 | Prisma + migration: `ChildGoal`, `ChildGoalEvent`, enums | S | H1 |
| I2 | `goals/lifecycle.ts` pure transition rules (table in §4.1) **+ tests** (every allowed/forbidden transition, reason required, therapy enrolment required) | M | I1 |
| I3 | `goals/child-goals.ts` + server actions: add from template (single & **bulk pick**), add **blank/custom** goal, achieve, remove (reason), reopen; snapshot title/category; write event + audit in one transaction | L | I2, Phase 0 A2 |
| I4 | Authorization: Specialist (owner of child) may do all; Therapist limited to *propose* (if ⛔-confirmed) in own therapy; Admin read-only on clinical content; extend `access.ts` + tests (role × therapy × assignment matrix) | M | I3, Phase 0 F7 |
| I5 | **Goals page** `/children/[id]/goals`: Active / Achieved / Removed tabs; grouped therapy → category; goal chips show last month's status + %; visible to all assigned users (satisfies "updated list has to be visible") | L | I3 |
| I6 | **Add-goals picker**: therapy → category → multi-select presets (already-active ones disabled) + "Add blank goal" inline; mobile-friendly. **Must work with an empty or partly-built library**: if a therapy has no goals yet, show *"No preset goals for Speech therapy yet"* with the blank-goal form front and centre (and, for admins, a link to the Goal library). A search box filters across categories because libraries will grow large | M | I3, H5 |
| I7 | Goal history drawer per goal (events with who/when/why) | S | I3 |
| I8 | Therapist "Propose add/remove" + specialist approval inbox (only if ⛔ confirmed) | M | I4 |
| I9 | Child detail page: link/summary card "12 active goals · 3 achieved" | S | I5 |

### J. Monthly cycle & carry-forward

| # | Task | Size | Depends |
|---|---|---|---|
| J1 | Prisma + migration: `MonthlyCycle` (unique child+month, `@db.Date` first-of-month) | S | I1 |
| J2 | `cycles/lifecycle.ts` state machine (PLANNING → IN_PROGRESS → REPORTING → IN_REVIEW → APPROVED, return-for-revision) **+ tests**; month maths in `APP_TIMEZONE` (IST month boundaries, 31→30-day months, year rollover) | M | J1 |
| J3 | `cycles/rollover.ts`: open next month's cycle; carry forward ACTIVE goals; skip inactive children; **idempotent** **+ tests** | M | J2 |
| J4 | Replace idle `worker.mjs` with a real scheduler: Postgres job table + poll loop, retry/backoff, per-job log, safe on restart; job `open-month` (configurable day/time) | L | J3 |
| J5 | Admin/specialist **manual "open month" / re-run** button for a child or all children, with result summary | S | J3 |
| J6 | Backfill command: create the current month's cycle for existing children on deploy | S | J3 |

### K. Monthly therapy plan & session grouping

| # | Task | Size | Depends |
|---|---|---|---|
| K1 | Prisma + migration: `MonthlyPlan` (versioned), `PlanSession`, `PlanSessionGoal` (unique goal per plan) | S | J1, Phase 0 F7 |
| K2 | `plans/grouping.ts` pure rules **+ tests**: one session per goal per plan; session therapy = goal therapy; therapist assigned to child for that therapy; soft cap warning; cannot approve with unassigned goals unless **deferred** | M | K1 |
| K3 | `plans/suggest.ts` **category-driven auto-suggest + tests**: given N sessions, keep same-category goals together, balance counts (±1), physio uses `sortOrder` contiguity; deterministic output | M | K2 |
| K4 | Server actions: create/rename/delete session, assign therapist, move goal in/out, defer goal, suggest, approve (creates new plan version), reopen | L | K2, Phase 0 A2 |
| K5 | **Plan builder UI** `/children/[id]/plan/[month]`: unassigned pool grouped by therapy → category; session cards; tap-to-assign (mobile) + drag-and-drop (desktop); live counts; validation messages | L | K4 |
| K6 | **My sessions** `/my-sessions` (therapist): this month's sessions, goals per session, last month's status/% beside each goal | M | K4 |
| K7 | Plan read-only view for all assigned users + print-friendly layout | S | K4 |

### L. Month-end progress (the center's scale)

| # | Task | Size | Depends |
|---|---|---|---|
| L1 | Prisma + migration: `GoalMonthlyProgress` with the two raw-SQL `CHECK` constraints | S | J1, I1 |
| L2 | `progress/scale.ts` — status ordinal, 10-step validation, consistency rule **+ tests** (every status × percent combination; `null` handling) | M | L1 |
| L3 | `progress/metrics.ts` — change vs previous month, status movement, therapy summary "reported X of Y, avg %", missing-data flags **+ tests** (first month, gap months, goal added mid-year, achieved goal) | M | L2 |
| L4 | Therapist **month-end entry** `/children/[id]/progress/[month]` (own therapy only): per goal status + percent **stepper (0–100 by 10)** + comment; last month pre-filled as reference; **bulk "no change"**; draft autosave; submit | L | L2, K4 |
| L5 | Submission locking: submitted entries not editable by therapist; specialist can **return** with a note | M | L4 |
| L6 | Specialist **validation queue** `/review`: per child/therapy, accept / correct with **required reason** / return; original value preserved; audited (replaces the placeholder page) | L | L5, Phase 0 A2 |
| L7 | **Completion tracker**: per child & therapy "reported / pending / overdue"; dashboard widgets for therapist, specialist, admin | M | L4 |
| L8 | Reminder job: nudge therapists with pending entries N days before/after month end (in-app first; email/WhatsApp later) | M | J4, L7 |

### M. Guided month-end flow

| # | Task | Size | Depends |
|---|---|---|---|
| M1 | Page `/children/[id]/month-end/[month]` with 4 ordered steps: **1 Report progress → 2 Achieve/Remove goals → 3 Add goals → 4 Build next month's plan**; each step shows status (locked / ready / done) | L | I5, L6, K5 |
| M2 | Step gating rules **+ tests**: step 2 needs all therapies' progress validated (or explicitly waived with reason); step 4 needs steps 2–3 done | M | M1 |
| M3 | Pre-populate step 2 suggestions from data: goals at `ACHIEVED/100%` → "mark achieved?"; goals `NOT_STARTED` for 2+ consecutive months → "review/remove?" | M | M1, L3 |
| M4 | On completion: cycle for month N → IN_REVIEW; next month's plan approved → cycle N+1 → IN_PROGRESS; audit entry | S | M2 |

### N. Seed data, migration & quality

| # | Task | Size | Depends |
|---|---|---|---|
| N1 | ~~Request remaining therapy goal lists~~ **Dropped.** The admin builds these in the app (Group H). Replaced by: **admin onboarding guide** + a short checklist per therapy ("add categories, then goals, then review") and an optional sample CSV template to speed up entry | S | H5 |
| N2 | Import existing children's **current goal lists and last month's progress** (CSV with preview + dedupe) so month 1 has a baseline | L | I3, L1 |
| N3 | Demo seed: a few children with goals, progress and plans for UAT/demo (dev/local only, never in production) | S | L1 |
| N4 | Integration tests with a real Postgres (compose): library duplicate guard (`@@unique(therapyId, titleKey)`), importer add-only guarantee, rollover idempotency, CHECK constraints reject bad rows, transaction rollback on failure | M | H4, H11, J3, L1 |
| N5 | Accessibility & mobile pass on goal picker, plan builder, entry stepper (touch targets ≥ 44px, keyboard operable, labels) | M | I6, K5, L4 |
| N6 | Performance check: 200 children × ~15 goals; plan builder and entry forms load < 3 s (NFR-02) | S | L4, K5 |

### Suggested build order

```mermaid
flowchart LR
    P0[Phase 0: therapies, audit, ChildTherapist] --> H[H: Admin goal library]
    H --> I[I: Child goals]
    I --> J[J: Monthly cycle + worker]
    J --> K[K: Plan + sessions]
    J --> L[L: Month-end progress]
    I --> L
    K --> M[M: Guided month-end flow]
    L --> M
    H --> H10[H10-H14: starter content + optional bulk import]
    M --> N2[N2: import baseline, UAT]
```

H, I can start as soon as Phase 0's `Therapy` table and audit log exist. **K and L can run in parallel** once J is done.

### Effort

| Group | Effort (1 dev) |
|---|---|
| H Goal library (admin-managed H1–H9: 8–10 d; starter content + bulk import H10–H14: 4–5 d) | 12–15 d |
| I Child goals | 7–9 d |
| J Cycle & worker | 5–6 d |
| K Plan & sessions | 8–10 d |
| L Month-end progress | 8–10 d |
| M Guided flow | 4–5 d |
| N Data & quality | 6–8 d |
| **Total** | **≈ 50–63 dev-days ≈ 10–13 weeks (1 dev) · 6–8 weeks (2 devs)** |

The goal library grew from 5–7 to 12–15 days because it is now a full administrator feature (duplicate detection, quick-add, promote-blank-goal, empty-state handling) and not a one-off import. **If time is tight, the secondary items (H10–H14: starter content and CSV import) can be deferred without blocking anything else**; the core admin screen (H1–H8) plus blank goals is enough to run the whole monthly cycle.

---

## 6. Decisions needed from the center

1. ⛔ **Status ladder.** Confirm order and meaning: *Not started → With support → Emerging → Progress → Achieved*. The document lists "Achieved / Emerging / with support / progress" unordered. Specifically: is **"With support"** lower than **"Emerging"**? Is there a separate "Not started"?
2. ⛔ **Achieved ⇔ 100%.** May a goal be 100% but not "Achieved" (e.g. awaiting specialist confirmation)? May "Achieved" be less than 100%? The plan enforces *Achieved ⇔ 100%*.
3. ⛔ **Goal categories** in §3 (physio 5, OT 7). Approve / rename / regroup. Provide categories for other therapies.
4. **Clean-up of the sample list (only matters for the starter content in H10):** merge *"Strength training weights lift/pull/push"* with *"Weight training-lift, push, pull"*? Reword *"Auditory SI"*, *"Visual SI"*, *"Primitive reflex integration"* as measurable goals? Split *"Grasp"* into specific grasps? If the center prefers, we can skip the starter content entirely and let the admin enter everything; this is no longer a blocker.
5. ~~Remaining preset lists~~ **Resolved:** the supplied lists were examples; the administrator adds goals for every therapy in the app. Still to confirm: do *Special school* and *Vocational training* take goals at all (`takesGoals` flag)? And **who maintains the library day to day** — one named admin, or also specialists (H9)?
6. ⛔ **Who may add/remove goals and group sessions** — Specialist only, or therapists *propose* and the Specialist approves (drives I4/I8)? **Separately: who may add goals to the *library*** — administrator only (default), or specialists too (H9)? Library quality depends on a single accountable owner.
7. **Blank goals:** may therapists create them? Should a recurring blank goal be promotable into the preset library by an admin?
8. **Remove goal:** is a reason mandatory? Can a removed goal be re-added later (plan: yes, as *Reopened*)?
9. **"Plan for next month"** — is it a list of goals per therapy only, or also sessions per week, duration, and activities/notes per goal? (Plan assumes goals + therapist grouping + optional notes.)
10. **Session meaning**: weekly slot, N per month, or just a grouping? Is there any attendance/scheduling need?
11. **One therapist, several therapies?** And may the same goal be worked in two therapies' sessions (e.g. a walking goal in both Physio and OT)?
12. **Who reports a goal** when two therapists both work on it? (Plan: the owner of the goal's therapy.)
13. **Month boundary & deadlines:** calendar month; by which day must therapists report and the plan be approved?
14. **Percent meaning:** is it "% of the goal achieved" (progress toward the target) for every therapy, including Behaviour where a frequency reduction may be the target?
15. **Historical data:** is there existing monthly data (paper/Excel) to import for baselines (N2)?

---

## 7. Risks specific to this scope

| Risk | Mitigation |
|---|---|
| Sample list categories are embedded in free text and inconsistent | Starter content is curated by an explicit map; importer never parses titles; preview before applying |
| **Library grows messy once many people add goals** (duplicates, inconsistent wording, 200+ goals per therapy) | Exact-duplicate block + near-duplicate warning (H2), categories, search in the picker (I6), retire-not-delete, a single accountable library owner, and the *promote blank goal* queue (H7) so ad-hoc goals are reviewed rather than multiplied |
| **Admin has no time to build the library before go-live**, so therapies start empty | Blank goals always work (I6); Quick-add (H6) and CSV import (H12) make bulk entry fast; the Goal library page highlights therapies with zero goals (H8); onboarding checklist (N1) |
| An admin edits a goal's wording and silently changes past records | `ChildGoal` snapshots title/category; the edit screen states how many children use the goal; approved reports are frozen |
| Therapists find 10%-step entry slow across many goals | Pre-fill from last month, bulk "no change", segmented stepper with ±10 buttons, keyboard/number input fallback |
| Goal edits change historical reports | Snapshots on `ChildGoal`; reports are frozen at approval |
| Cycle job runs twice / misses a month | Idempotent rollover, unique (child, month), manual re-run, backfill command |
| Group sizes unbalanced by auto-suggest | Deterministic algorithm with ±1 balance, always editable, never auto-approved |
