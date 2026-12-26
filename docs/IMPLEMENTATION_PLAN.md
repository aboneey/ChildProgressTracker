# Child Progress Tracker — Architecture Review & Implementation Plan

Basis: BRD v1.2 (26 Nov 2026) + the enhanced requirements (monthly therapist reporting, monthly therapy plan, objective progress metrics, preset/blank goals, goal grouping into sessions across the therapies in the admin-managed Therapy catalogue — chiefly Physiotherapy, Occupational therapy, Behaviour therapy, Speech therapy and IEP/Academics). **Revision 2** also reflects `STUDENT PROFORMA.docx` and `For all therapy plan goals.docx`.

> **Revision 3 (UI/UX mockups and style guide).** The Children Directory, Student Proforma, Profile & Therapy Settings mockups, the Evolution CDC style guide and theme CSS are now the design basis. The changes, decisions and tasks are in `docs/UI_IMPLEMENTATION_TASKS.md`. Section 11 summarises the phase impact.

---

## 1. Executive summary

The BRD describes a **generic "weekly rating → specialist validation → AI monthly report"** system. The enhanced requirements describe something quite different and more clinical: a **goal-centric, monthly-cycle therapy planning and reporting system** run by multiple therapists, each responsible for one therapy.

| | BRD v1.2 | Enhanced requirement |
|---|---|---|
| Unit of work | Weekly questionnaire (0–3 scale) per child | **Goal** per child, tracked monthly |
| Cadence | Weekly observation, monthly report | **Monthly cycle**: close last month + plan this month |
| Who reports | Center Staff (observer), Specialist (validator) | **Each therapist, for their own therapy** reports on their goals; Specialist/coordinator reviews |
| Progress measure | Rating scale per question | **% improvement + level of support/prompt** per goal |
| Content source | Configurable assessment templates | **Preset goal library + blank/custom goals** |
| Planning | Not in BRD | **Monthly Therapy Plan**, goals grouped into sessions by therapy |
| Therapies | Not modelled | Admin-managed catalogue: Physiotherapy, OT, Behaviour, Speech, Autism, Remedial teaching/IEP, ADL, Special school, Vocational |
| Progress scale | 0–3 rating per question | **Status (Achieved / Emerging / With support / Progress) + % in steps of 10** |
| Goal source | Configurable questions | **Administrator-managed library of goals per therapy, grouped in categories**, plus blank goals. The 45 goals supplied (20 physio, 25 OT) are **samples / optional starter content**, not the full library |
| Month end | Report generated | **Report progress → achieve/remove goals → add goals → update next month's plan** |
| Output | AI narrative report | **Shareable monthly pack**: last-month results + this-month plan |

**Key architectural conclusion:** the **Goal** (not the Question/Observation) must become the central domain entity. The BRD's weekly-observation workflow should be kept but demoted to an *optional input* feeding monthly goal progress, rather than being the backbone. The existing "plumbing" (auth, sessions, roles, child profiles, assignments, PWA shell, Docker, migrations) is solid and reusable as-is.

---

## 2. Current state assessment

### 2.1 What exists (reuse as-is)

| Area | State | Notes |
|---|---|---|
| Stack | Next.js 16 / React 19 / TS / Prisma 6 / Postgres 16 / Zod | Matches BRD §8 |
| Deployment | Dockerfile, docker-compose (db, app, worker), entrypoint runs migrate + seed, `/api/health` | Good; production hardening pending |
| Auth | Password hashing, server sessions (idle 30 min / max 12 h), login throttle, forced password change, admin account mgmt (create / role / activate / reset password) | Solid. **No MFA, no password recovery, in-memory throttle** |
| Roles | `ADMIN`, `STAFF` (labelled "Therapist"), `SPECIALIST` | **Insufficient** — see 2.3 |
| Child profile | Code, name, DOB, enrolment, status, retention flag, 1 specialist, N assigned users | Good base. Admin-only create/edit |
| Access control | `childScope()` / `canViewChild()` with unit tests | Good pattern — extend, don't replace |
| PWA | Service worker, manifest, offline page, responsive shell | Good |
| Tests | Node test runner on auth + children logic | Pattern to follow (pure logic modules + `.test.ts`) |

### 2.2 What is stubbed / missing

- `/observations`, `/review`, `/reports` pages are **empty placeholders**.
- `worker.mjs` is an **idle loop** (no scheduler, no jobs).
- Prisma schema contains **only** `SystemSetting`, `User`, `Child`, `ChildAssignment`, `Session`.
- **No audit log** (BRD FR-11), no MFA (FR-01.7), no password recovery (FR-01.6), no backups (FR-12), no PDF, no AI integration, no dashboards, no tests of UI flows.
- No git repository (`fatal: not a git repository`) — **initialise version control first**.

### 2.3 Gaps in the current model vs. the new requirements

1. **Roles are too coarse.** `STAFF` is one role labelled "Therapist", but we need to know *which therapy* (Physio/OT/Behaviour/Speech/…). A therapist's therapy drives which goals they own and which sessions they run.
2. **Assignment is child ↔ user only**, with no therapy. We need *child ↔ therapist ↔ therapy*.
3. **Specialist scoping is `specialistId` on the child** — this works as the "coordinator/case owner" and can stay.
4. **No concept of goals, plans, sessions, monthly cycles, or support levels.**

---

## 3. Recommended domain model

### 3.1 Core concepts

> **Revision 2 (after `For all therapy plan goals.docx` and `STUDENT PROFORMA.docx`):** the fixed `Discipline` table is replaced by the admin-managed **`Therapy`** catalogue (see `STUDENT_PROFILE_TASKS.md` §4). A **`GoalCategory`** level is added under each therapy (e.g. OT "Vestibular & proprioceptive SI", Physio "Gross motor milestones"). Goal progress now uses the center's own scale (status + percentage in steps of 10) instead of the prompt-hierarchy proposed in revision 1. A `ChildGoalEvent` history table records the "add goal / remove goal" actions done at each month end.

```mermaid
erDiagram
    Child ||--o{ ChildTherapyEnrollment : "enrolled for"
    Therapy ||--o{ ChildTherapyEnrollment : "is"
    Child ||--o{ ChildTherapist : "assigned to"
    User ||--o{ ChildTherapist : "is"
    Therapy ||--o{ ChildTherapist : "for"
    Therapy ||--o{ GoalCategory : "groups"
    GoalCategory ||--o{ GoalTemplate : "contains"
    Therapy ||--o{ GoalTemplate : "owns"
    GoalTemplate ||--o{ ChildGoal : "instantiated as"
    Child ||--o{ ChildGoal : "has"
    ChildGoal ||--o{ ChildGoalEvent : "history"
    Child ||--o{ MonthlyCycle : "has"
    MonthlyCycle ||--o{ MonthlyPlan : "contains"
    MonthlyCycle ||--o{ GoalMonthlyProgress : "records"
    ChildGoal ||--o{ GoalMonthlyProgress : "measured in"
    MonthlyPlan ||--o{ PlanSession : "split into"
    Therapy ||--o{ PlanSession : "for"
    User ||--o{ PlanSession : "led by"
    PlanSession ||--o{ PlanSessionGoal : "targets"
    ChildGoal ||--o{ PlanSessionGoal : "assigned in"
    MonthlyCycle ||--o{ MonthlyReport : "produces"
```

### 3.2 Entities

| Entity | Purpose | Key fields |
|---|---|---|
| `Therapy` | **Admin-managed catalogue** (replaces fixed `Discipline`): Physiotherapy, OT, Behaviour, Speech, Autism, Remedial teaching, ADL, Special school, Vocational … | `code`, `name`, `kind`, `takesGoals`, `active`, `sortOrder`, `isOther` |
| `ChildTherapist` | Links a user to a child **for a therapy** | `childId`, `userId`, `therapyId` (unique per child+therapy+user) |
| `GoalCategory` | Sub-grouping of goals inside a therapy; basis for "group similar goals" | `therapyId`, `name` (e.g. "Vestibular & proprioceptive SI", "Tactile SI", "Gross motor milestones"), `sortOrder`, `active` |
| `GoalTemplate` | **Preset goal library, maintained by the administrator in the app for every therapy** (starter content optional) | `therapyId`, `categoryId?`, `title`, `titleKey` (normalised, for duplicate detection), `description?`, `sortOrder`, `active`, `sourceKey?` (only for starter/imported goals), `createdById?`; unique(`therapyId`, `titleKey`) |
| `ChildGoal` | A goal assigned to a child (from a preset **or blank/custom**) | `childId`, `templateId?`, `therapyId`, `categoryId?`, `title` (snapshot), `description?`, `status` (ACTIVE / ACHIEVED / REMOVED), `addedMonth`, `closedMonth?`, `closedReason?`, `isCustom`, `createdBy` |
| `ChildGoalEvent` | **Append-only goal lifecycle** — records "add goal / remove goal / achieved / reopened" at each month end | `childGoalId`, `cycleId?`, `type` (ADDED / REMOVED / ACHIEVED / REOPENED), `reason?`, `actorId`, `at` |
| `MonthlyCycle` | One per child per calendar month; state machine | `childId`, `month` (date, first-of-month), `status` (PLANNING / IN_PROGRESS / REPORTING / IN_REVIEW / APPROVED), unique(childId, month) |
| `GoalMonthlyProgress` | **The objective measure** — one row per goal per month | `cycleId`, `childGoalId`, `progressStatus` (enum, see §3.3), `percent` (0,10,…,100; null = not reported), `comment`, `reportedBy`, `reportedAt`, `validationStatus`, `validatedBy`, `validatedAt`; unique(cycleId, childGoalId) |
| `MonthlyPlan` | The **this-month therapy plan** for a child | `cycleId`, `status` (DRAFT / APPROVED), `approvedBy`, `approvedAt`, `version` |
| `PlanSession` | A session slot allotted to a therapist for a therapy | `planId`, `therapyId`, `therapistId`, `label` ("PT Session 1"), `sessionsPerWeek?`, `durationMin?` |
| `PlanSessionGoal` | **Goal-to-session grouping** | `sessionId`, `childGoalId`, `sortOrder` |
| `MonthlyReport` | Shareable output (immutable once approved) | `cycleId`, `version`, `status`, `contentJson` (frozen snapshot), `pdfPath`, `approvedBy`, `approvedAt`, AI metadata |
| `AuditLog` | Append-only | `actorId`, `action`, `entityType`, `entityId`, `childId?`, `before/after` JSON, `at` |

### 3.3 Objective progress vocabulary (settled by the center's goals document)

> **Revision 2.** Revision 1 proposed a 7-level prompt hierarchy and trial-accuracy maths. The center's own document ("Progress to be mentioned as … Achieved / Emerging / with support / progress … mention progress as percentage … in 10's") supersedes that. We adopt the center's scale as written and drop trials/accuracy fields.

Each goal, each month, is reported with **two values**:

1. **Progress status** — an ordered enum so it can be trended month to month:

   | Code | Label (center's wording) | Ordinal | Meaning (confirm — see §8) |
   |---|---|---|---|
   | `NOT_STARTED` | Not started / not worked on | 0 | No work or no data this month |
   | `WITH_SUPPORT` | With support | 1 | Performs only with physical/verbal help |
   | `EMERGING` | Emerging | 2 | Beginning to show the skill |
   | `IN_PROGRESS` | Progress | 3 | Improving, not yet consistent |
   | `ACHIEVED` | Achieved | 4 | Goal met — candidate to close |

   The source text lists "Achieved / Emerging / with support / progress" in no particular order; the ordinal above is a *proposal* that the center's clinicians must confirm (including whether "With support" really sits below "Emerging"). The level of support/prompt is therefore carried **by the status itself**, which keeps the monthly form to one dropdown + one number per goal.

2. **Percentage** — `0, 10, 20, … 100`. Enforced as an integer multiple of 10 (DB `CHECK (percent % 10 = 0 AND percent BETWEEN 0 AND 100)`, Zod, and a stepper/segmented control in the UI — never a free-text box). `NULL` means *not reported* and must never be treated as 0% (BRD FR-04 acceptance criterion).

**Derived values (computed in a pure, unit-tested module `progress/metrics.ts`, never typed in):**

| Metric | Formula |
|---|---|
| Change vs last month | `percent(this) − percent(prev)` in percentage points; `null` if either month is unreported |
| Status movement | `ordinal(this) − ordinal(prev)` shown as "With support → Emerging" |
| Therapy summary | mean percent of **reported** goals in the therapy, plus count of goals reported / total (so an unreported goal is visibly missing, not averaged in as 0) |
| Consistency rule | `ACHIEVED` ⇒ `percent = 100`; `percent = 100` ⇒ status must be `ACHIEVED`; `NOT_STARTED` ⇒ `percent ∈ {null, 0}`. Violations are rejected with a clear message |

The consistency rule is important: a free combination (e.g. "Achieved" at 30%) would make reports contradictory.

### 3.3.1 Goal lifecycle at month end ("add goal, remove goal; update plan")

At each month end, per child, three things happen — modelled explicitly so the history is auditable and can appear in the report:

| Action | Effect | Event recorded |
|---|---|---|
| **Achieved** | `ChildGoal.status = ACHIEVED`, `closedMonth = M`; drops out of next month's plan | `ACHIEVED` |
| **Remove goal** | `status = REMOVED` with a **required reason** (e.g. "not appropriate", "merged with another"); drops out of next month | `REMOVED` |
| **Add goal** | New `ChildGoal` from a preset **or blank/custom**; appears in next month's plan | `ADDED` |
| *(undo)* **Reopen** | Allowed for ACHIEVED/REMOVED goals (e.g. regression); creates a new event, never deletes history | `REOPENED` |

Goals that are neither achieved nor removed are **carried forward automatically** (§4.3).

---

## 4. Workflow design — the monthly cycle

```mermaid
stateDiagram-v2
    [*] --> Planning: Month opens (auto-created by worker)
    Planning --> InProgress: Plan approved
    InProgress --> Reporting: Month end (prev month goals)
    Reporting --> InReview: All therapies submitted
    InReview --> Approved: Specialist approves
    Approved --> [*]
    InReview --> Reporting: Returned for revision
```

Practically, at the turn of each month the **same cycle event does two things** for each child:

```mermaid
flowchart LR
    A[Month N ends] --> B[Close Month N: therapists report status + % in 10s per goal]
    B --> C[Specialist validates; marks goals ACHIEVED or REMOVED]
    C --> D[Specialist adds new goals - preset or blank]
    D --> E[Group active goals into sessions per therapy, guided by goal category]
    E --> F[Approve Month N+1 plan]
    C --> G[Monthly report: Month N results]
    F --> G2[Monthly report: Month N+1 plan]
    G --> H[Shareable pack = results + plan -> PDF]
    G2 --> H
```

### 4.1 Role responsibilities (revised)

| Role | Responsibilities |
|---|---|
| **Admin** | Users, therapy / diagnosis / branch catalogues, enrolment, therapist ↔ child ↔ therapy assignment, **goal library and goal-category management**. *No clinical-content access by default (per BRD §5.1).* |
| **Therapist** (assigned per therapy) | Report monthly progress (**status + % in steps of 10 + comment**) on **goals in their therapy** for assigned children; see their sessions and the goals grouped into them; propose add/remove of goals. Cannot approve. |
| **Child Specialist** (coordinator / case owner) | Owns the child's goal list: approve/add/remove goals (preset or blank), mark achieved, **group goals into sessions and assign to therapists**, validate therapist reports, approve plan and report, download/share PDF. |

> **Open question:** who may *add* goals and *group* them — only the Specialist, or also the therapist for their own therapy? Suggested default: Specialist owns the whole list and the grouping; therapists may **propose** adding/removing goals in their therapy (status `PROPOSED`) which the Specialist approves. Confirm.

### 4.2 Goal grouping rule (your 12-goals → 4-per-session example)

- A child's **active goals** for the month = goals with status ACTIVE (not ACHIEVED / REMOVED).
- The Specialist opens the **Plan builder** for the new month: left pane = *unassigned active goals*, **grouped by therapy then by goal category** (e.g. OT → "Vestibular & proprioceptive SI" × 4, "Tactile SI" × 3), right pane = *session cards* (e.g. "OT – Session A → Therapist X").
- Drag/tap goals into a session. Rules enforced server-side:
  1. A goal belongs to **exactly one session per month** (or is explicitly "not targeted this month").
  2. The session's therapy must match the goal's therapy (cross-therapy placement only via an explicit override flag).
  3. The session therapist must be assigned to the child **for that therapy** (`ChildTherapist`).
  4. Warn (not block) if a session exceeds a configurable cap (e.g. > 5 goals).
  5. Plan can't be approved with unassigned active goals unless the Specialist marks them "deferred".
- **Category-driven auto-suggest** (now a first-class feature, not a stretch): because the supplied OT list is already clustered by sensory type, "Suggest grouping" fills N sessions by keeping goals of the same category together and balancing counts, e.g. 12 OT goals → 4 sessions: *Vestibular/proprioceptive*, *Tactile*, *Oral/olfactory/gustatory*, *Strength & coordination*. For **physiotherapy**, where goals are a developmental sequence, auto-suggest respects `sortOrder` so adjacent milestones (e.g. *Sit with support → Sit without support*) land in the same session. The Specialist can always override.

### 4.3 Month rollover

On month close the system **carries forward** every ACTIVE goal into next month's cycle automatically (with last month's status and percent shown as the "starting point"), so the Specialist only has to (a) mark *achieved* goals, (b) **remove** goals no longer relevant (reason required), (c) **add** new goals (preset or blank), (d) regroup into sessions. This is the single biggest usability win — it keeps monthly effort to *deltas*, not re-entry. It maps one-to-one onto the center's own instruction: *"Progress at the end of month, updated plan for next month … add goal, remove goal; update plan."*

**Cycle ordering rule:** the month-end screen is a single guided flow per child with four ordered steps — **1. Report progress → 2. Close/remove goals → 3. Add goals → 4. Build next month's plan** — and a step is locked until the previous one is complete, so the plan is never built on stale goals.

---

## 5. Shareable output ("monthly pack")

One PDF (and an on-screen view) per child per month containing:

1. **Header:** child, month, centre branding, therapists, specialist.
2. **Last month results** — per therapy, then per goal category, a table of goals:

   | Goal | Last month | This month | Change | Status (prev → now) |
   |---|---|---|---|---|
   | Sit with support | 40% | 70% | **+30 pts** | With support → Progress |
   | Walk with support | 70% | 100% | +30 pts | Progress → ✅ Achieved |
   | Swing (Vestibular & proprioceptive SI) | — | 30% | new | — → Emerging |

   Per therapy footer: *goals reported 9 of 10 · average 63% · 2 achieved*.
3. **Achievements** — goals completed this month; **goals added / removed** this month (from `ChildGoalEvent`, with removal reasons).
4. **This month's plan** — sessions by therapy, therapist, and the goals grouped into each.
5. **Summary charts** — % toward goals by therapy; status movement (how many goals moved up a level).
6. **Therapist/specialist comments** and approval stamp.

Because the figures are structured data, **the numbers come from the database, never from AI**. AI (BRD FR-08) is limited to drafting the *narrative paragraph* from those numbers, with the FR-08.12 guardrails (no diagnoses). Make AI strictly optional so the report works without it — it is the most deferrable item and has the highest privacy/consent risk (NFR-16).

Approved reports are **immutable, versioned snapshots** (`contentJson`), so later edits to goal titles or templates never alter a historical report.

---

## 6. Technical architecture decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | **Keep Next.js monolith + Prisma + Postgres + Docker Compose** | Matches BRD, existing code, NFR-11 portability. No re-platform. |
| D2 | **Pure domain modules with unit tests** (`src/server/goals/`, `.../cycles/`, `.../plans/`, `.../reports/`) | Mirrors existing `children/profile.ts` + `.test.ts` pattern; business rules (grouping, % maths, state transitions) are testable without DB/UI. |
| D3 | **Extend `childScope` into a single authorization module** with per-therapy rules (therapist sees only own-therapy goals for write; read of whole plan allowed for assigned child) | One place to audit access, as already started in `access.ts`. |
| D4 | **Replace `UserRole.STAFF` semantic with therapy-aware assignment**, not new roles | Keep 3 roles (ADMIN/STAFF/SPECIALIST); add therapy on the *assignment* (`ChildTherapist`). Avoids role explosion; a therapist can cover 2 therapies. Rename label stays "Therapist". |
| D5 | **Snapshot text onto `ChildGoal`** (title/description copied from template) | FR-03.6 / historical interpretability; template edits never rewrite history. |
| D6 | **Append-only `AuditLog` written inside the same transaction** as every mutation | FR-11; build it *early* (Phase 0) so every later feature uses it from day one. |
| D7 | **Worker = real scheduler** (pg-based job table, e.g. `pg-boss`, or a simple `Job` table + poll) | Replace the idle `worker.mjs`; needed for month rollover, reminders, report generation. Postgres-backed avoids adding Redis. |
| D8 | **PDF: server-side HTML→PDF** (Playwright/Chromium or `@react-pdf/renderer`) | Needs Devanagari/regional-script support? If reports may include Indian languages choose Chromium (better font handling). Confirm language (BRD item 13: English). |
| D9 | **Weekly observations become optional inputs**, kept simple (Phase 3) | The enhanced requirement doesn't need them for the monthly report; implement only if the center still wants weekly capture. Avoids building the whole assessment-template engine (FR-03) up front. |
| D10 | **Time handling:** `MonthlyCycle.month` stored as a `@db.Date` first-of-month; all rollover logic uses `APP_TIMEZONE` (already supported via `calendarDate`) | Avoids month-boundary bugs in IST. |
| D11 | **Progress = center's scale: status enum + percent in steps of 10, with a consistency rule** (ACHIEVED ⇔ 100%). Enforced at three layers: DB `CHECK`, Zod, UI control | The center specified this; constraining it in the schema prevents contradictory reports. Drops trial/accuracy fields from revision 1. |
| D12 | **Goal library is administrator-managed data, edited in the app — not code and not an import pipeline.** `GoalCategory` + `GoalTemplate` have full admin add / edit / reorder / retire / delete-if-unused for **every** therapy that takes goals. Exact-duplicate titles are blocked and near-duplicates warned (`titleKey`). A **bulk CSV import** and the **starter content** for Physio/OT are optional, **add-only** conveniences; starter content is applied only to a therapy that has no goals yet | The center clarified the supplied lists were *examples*; they will build the whole library themselves. The system must therefore make building a large, clean library fast and safe: quick-add of many goals, duplicate protection, categories, search, and promoting ad-hoc blank goals into the library. History stays safe because `ChildGoal` snapshots wording at assignment. |
| D13 | **`ChildGoalEvent` is append-only**; `ChildGoal.status` is a cache of the latest event | "Add goal / remove goal" must be auditable and reportable ("2 goals added, 1 removed"). |

### 6.1 Proposed folder layout (additions)

```
prisma/
  migrations/…_catalogues/            # Branch, Diagnosis, Therapy, child profile fields, enrolments
  migrations/…_goals/                 # GoalCategory, GoalTemplate, ChildGoal, ChildGoalEvent
  migrations/…_cycles_progress/       # MonthlyCycle, GoalMonthlyProgress (+ CHECK constraints)
  migrations/…_plans_sessions/        # MonthlyPlan, PlanSession, PlanSessionGoal
  migrations/…_reports_audit/         # MonthlyReport, AuditLog
  data/goals/                         # physiotherapy.json, occupational-therapy.json, … (curated, versioned)
  seed.ts                             # idempotent: branches, diagnoses, therapies, goal library
src/server/
  audit/            log.ts, query.ts
  catalogues/       branches/, diagnoses/, therapies/   (rules.ts + actions.ts + tests)
  goals/            library.ts (template + category CRUD), importer.ts (+test), child-goals.ts,
                    lifecycle.ts (add/remove/achieve/reopen + test)
  cycles/           lifecycle.ts (state machine +test), rollover.ts (+test)
  progress/         scale.ts (status enum, 10% steps, consistency rule +test),
                    metrics.ts (change vs last month, therapy summary +test), entry.ts
  plans/            grouping.ts (rules + category auto-suggest +test), actions.ts
  reports/          build.ts (snapshot), pdf.ts, narrative.ts (AI, optional)
  jobs/             queue.ts, handlers/*
src/app/(portal)/
  children/[id]/goals/            # goal list by therapy → category; add preset/blank; achieve/remove
  children/[id]/month-end/[month]/# guided 4-step flow: report → close → add → plan
  children/[id]/plan/[month]/     # plan builder (goal → session grouping)
  my-sessions/                    # therapist: this month's sessions + grouped goals
  reports/[childId]/[month]/      # review, approve, PDF
  admin/goal-library/             # categories + templates + import
  admin/therapies/  admin/diagnoses/  admin/branches/
```

---

## 7. Phased delivery plan

Estimates assume 1–2 developers. They replace BRD §13's phasing. **Revision 2** inserts the catalogue/profile work (from the Student Proforma) into Phase 0 and replaces the "discipline" concept with "therapy" throughout. The detailed task breakdown for Phase 0 is in `STUDENT_PROFILE_TASKS.md`; the detailed task breakdown for Phases 1–3 is in `THERAPY_GOALS_TASKS.md`.

### Phase 0 — Foundations, catalogues & student profile (≈ 3–4 weeks)

- `git init`, branching, CI (lint + `npm test` + `tsc` + build); widen the `npm test` glob.
- **Audit log** module wired into existing admin/child actions.
- **Branch**, **Diagnosis** and **Therapy** admin-managed catalogues (add / edit / deactivate / delete-if-unused).
- Student proforma fields on `Child` (parents, address, contact, UDID, admission no., branch).
- Multi-select **diagnoses** and **therapy enrolments** per child.
- `ChildTherapist(childId, userId, therapyId)` — therapist assigned **per therapy**; migrate existing `ChildAssignment` rows.
- Move login throttle to Postgres (in-memory breaks across restarts / instances).
- **Exit:** a child can be enrolled with the full proforma, multiple diagnoses and therapies, and a named therapist per therapy.

### Phase 1 — Goal library & per-child goal list (≈ 3 weeks core; +1 week if starter content and CSV import are included)

- `GoalCategory` + `GoalTemplate` data model; **administrator goal-library screen for every therapy** (add / edit / reorder / retire / delete-if-unused, quick-add of many goals at once, duplicate detection, promote a blank goal into the library).
- *Optional, deferrable:* starter content for Physio/OT (the supplied 45-goal sample) and a CSV bulk import.
- `ChildGoal` + append-only `ChildGoalEvent`: assign presets, create **blank/custom** goals, **achieve**, **remove (reason required)**, **reopen**.
- Child page → **Goals** view: active / achieved / removed, grouped therapy → category.
- Unit tests: lifecycle transitions, importer idempotency, access.
- **Exit:** specialist builds and maintains a child's goal list from presets and blanks; assigned therapists can see it. *(Satisfies "updated list has to be visible".)*

### Phase 2 — Monthly cycle, therapy plan & session grouping (≈ 2–3 weeks)

- `MonthlyCycle` + state machine; worker job to **open the next month** and **carry forward** active goals.
- **Plan builder UI** (tap-to-assign on mobile; drag-and-drop on desktop): sessions per therapy/therapist, group goals, §4.2 rules, **category-driven "Suggest grouping"**, versioned approval.
- Therapist view: **My sessions** → each session shows its grouped goals.
- **Exit:** the specialist turns 12 active goals into 4 sessions × 3 goals, assigns therapists, approves the plan.

### Phase 3 — Month-end progress, goal changes & validation (≈ 2 weeks)

- `progress/scale.ts`: the center's **status + percent-in-10s** scale with the consistency rule (unit-tested; DB `CHECK`).
- Therapist **month-end entry**: per goal in *their* therapy → status + percent + comment; bulk "no change from last month"; draft/submit; touch-friendly stepper.
- **Guided month-end flow** per child: report → remove/achieve → add goals → build next month's plan (steps locked in order).
- `metrics.ts`: change vs last month, status movement, therapy summaries (missing ≠ 0).
- Specialist **validation queue** (accept / correct with reason / return); corrections audited.
- Completion tracking: who has not reported (dashboard + reminder job).
- **Exit:** each month every therapist reports objectively, the specialist validates, closes/adds goals and approves next month's plan.

### Phase 4 — Monthly pack: report, PDF, sharing (≈ 2 weeks)

- Snapshot builder → `MonthlyReport` (last month's results + goal changes + next month's plan).
- Specialist review/edit comments, **approve → immutable version**, new version on correction.
- PDF generation, authenticated download only (FR-10.7), download audit.
- *Optional:* AI narrative summary (provider interface, minimal data, schema-validated output, human approval).
- Dashboards: Therapist (due reports), Specialist (queue), Admin (completion %).
- **Exit:** approved PDF containing last month's status/percent results, goals added/removed, and this month's plan, per child.

### Phase 5 — Security, ops, UAT & rollout (≈ 2–3 weeks)

- **MFA (TOTP) for Specialist & Admin**, password recovery (FR-01.6), re-auth for sensitive ops.
- Encrypted backups (DB + PDFs), off-site copy, failure alerts, **documented and tested restore** (FR-12).
- HTTPS reverse proxy (Caddy/Nginx), secure headers/CSP, rate limits, `SESSION_COOKIE_SECURE=true`, remove default seed credentials from `docker-compose.yml` for prod.
- Load test (10 concurrent, 200 children), accessibility pass, UAT with real therapists.
- **Import of existing students and last month's progress** so month 1 has a baseline.

### Future (unchanged from BRD)
Parent portal (publish approved report versions), notifications, weekly-observation engine, multilingual reports.

### Timeline summary

| Phase | Weeks | Cumulative |
|---|---|---|
| 0 Foundations + catalogues + profile | 3–4 | 3–4 |
| 1 Goal library & child goals (core; +1 week for optional starter content / CSV import) | 3 | 6–7 |
| 2 Plan & sessions | 2–3 | 8–10 |
| 3 Month-end progress | 2 | 9–11 |
| 4 Report / PDF | 2 | 11–13 |
| 5 Security / UAT | 2–3 | 14–17 |

The earlier 11–13 week estimate grows to **14–17 weeks** because (a) the proforma added a real catalogue/profile phase (≈ 3 weeks) that the first plan did not include, and (b) the goal library is now a full administrator feature for every therapy (≈ 1 extra week) rather than a one-off import. Both are estimates for a single developer; two developers can run the goal library, plan builder and month-end progress partly in parallel (see `THERAPY_GOALS_TASKS.md` build order). Phases 1–4 still deliver the core value; if time is tight, ship **0→1→2→3→4 with PDF but without AI, MFA slipping to just before go-live**. Phase 5 hardening is non-negotiable before real child data is entered.

---

## 8. Open decisions to confirm with the center (blockers marked ⛔)

**Resolved by the goals document (no longer open):**
- ~~Definition of "% improvement"~~ → center's scale: status + percentage in steps of 10 (§3.3).
- ~~Support/prompt scale~~ → carried by the status; no separate prompt hierarchy.
- ~~Session/goal grouping basis~~ → category-driven (OT list is already clustered by sensory type).
- ~~Add/remove goals at month end~~ → confirmed as a first-class monthly step (§3.3.1).

**Still open:**

1. ⛔ **Status ordering and meaning.** The document lists "Achieved / Emerging / with support / progress" unordered. Confirm the ladder in §3.3 (Not started → With support → Emerging → Progress → Achieved) and the rule *Achieved ⇔ 100%*. Is "With support" really lower than "Emerging"?
2. ~~**Missing preset lists.**~~ **Resolved:** the supplied Physio/OT lists were examples. The administrator creates goals for **every** therapy in the app, so no further lists are needed from the center. Still to confirm: which therapies take goals at all (*Special school*, *Vocational training*?), and **who owns the library** (one admin vs. specialists too).
3. **Goal categories** (no longer blocking). The OT/Physio groupings in `THERAPY_GOALS_TASKS.md` §3 are only starter content; administrators define categories for each therapy in the app. Worth a short session on *how* to group (categories drive "Suggest grouping").
4. **Sample-list clean-up** (only matters if the starter content is used): duplicate "Strength training…" / "Weight training…", typos, vague entries. Can be skipped by entering everything by hand.
5. ⛔ **Who can add / remove goals and who groups them into sessions** — Specialist only, or may therapists propose?
6. **Session structure:** recurring weekly slot, N sessions per month, or just a grouping label? (Scheduling/attendance remain out of scope.)
7. Can **one therapist cover multiple therapies**, and can a goal appear in more than one session?
8. **Achieved** decided by whom — therapist recommends, specialist confirms? Can it be reopened (regression)? (Plan assumes yes, with an event.)
9. **Removed goals:** is a reason mandatory? Can a removed goal be re-added later? (Plan assumes reason required, reopen allowed.)
10. Is **weekly observation still required**, or is monthly reporting sufficient? (Decides whether FR-03/FR-04 are built.)
11. How are reports **shared** (download/print/WhatsApp) — parent portal is future; affects watermarking.
12. AI narrative **in or out** of the first release? Data-residency/consent sign-off required.
13. Retention, consent, DPDP Act obligations for children's data — legal input before production.
14. Report language (English) and the center's logo/format for the PDF.

---

## 9. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Status/percent combinations contradict each other (e.g. "Achieved" at 30%) | Untrustworthy reports | Consistency rule enforced in DB `CHECK`, Zod and UI; unit-tested |
| Therapists treat unreported goals as 0% | Understated progress | `NULL` = not reported; summaries show "reported X of Y"; never averaged as 0 |
| Monthly data-entry burden (≈ 12 goals × 5 therapies × 100+ kids) | Low adoption | Carry-forward, last month pre-filled, bulk "no change", mobile stepper, reminders |
| **Library quality degrades as many people add goals** (duplicates, inconsistent wording, hundreds of goals) — the sample list already shows duplicates and typos | Poor library, hard-to-use picker, inconsistent reports | Exact-duplicate block + near-duplicate warning, categories, picker search, retire-not-delete, one accountable library owner, review queue for promoted blank goals |
| **Library is empty for most therapies at go-live** (center builds it themselves) | Therapists blocked or forced to type blank goals for every child | Blank goals always work; quick-add and CSV import for fast bulk entry; "therapies with zero goals" highlighted for the admin; onboarding checklist; Physio/OT starter content as a worked example |
| Library edits rewrite history | Old reports change | `ChildGoal` snapshots title/category; reports are frozen snapshots |
| Scope creep into scheduling/attendance | Delays | "Session" = grouping container in v1 (decision #6) |
| Role/therapy authorization bugs leak a child's data | Privacy breach | One access module; test matrix (role × therapy × assignment); audit log |
| AI hallucination / privacy | Clinical + legal risk | Numbers from DB only; AI optional, narrative only, human approval, de-identified payload |
| Single-server data loss | Loss of clinical records | Phase 5 backups + tested restore before go-live |
| No git history today | No rollback, hard collaboration | Phase 0, day one |

---

## 10. Recommended immediate next steps

1. Ask the center for the **one confirmation that blocks Phase 3**: the status ladder (§8-1). Nothing blocks Phase 1 any more: the goal library is built by the administrator in the app. Everything else can proceed in parallel.
2. `git init`, set up CI, and start **Phase 0** (see `STUDENT_PROFILE_TASKS.md`).
3. *Optional:* while Phase 0 runs, turn the supplied Physio/OT sample into starter files so the app is not empty on day one; the center can edit or discard them later.
4. Build a **clickable low-fi prototype** of the **month-end guided flow** and the **plan builder**; these two screens determine adoption.

---

## 11. Revision 3: UI/UX mockups and style guide

**Inputs:** `Children_Directory_Mockup.pdf` (specialist home), `Student_Proforma_Intake_Mockup-v2.pdf`, `Child_Profile_Settings_Mockup-v4.pdf`, `Evolution_CDC_Style_Guide.pdf`, `evolution_cdc_theme.css`. Only desktop screens were supplied, and no Monthly Therapy Plan screen. Full detail: `docs/UI_IMPLEMENTATION_TASKS.md`.

### 11.1 What changes in the plan

- **Look:** the cream-and-green theme is replaced by the Evolution CDC slate-and-blue tokens (U1–U4, Phase 0). The success-600 confirm colour fails contrast for small text; it moves to success-700 (U3).
- **Specialist home:** the Review and Reports placeholders are replaced by the Children Directory: KPI cards, filters, an 8-column roster and a row action per child (U9–U15, Phase 2). Its KPIs and actions depend on plan states (U11).
- **Child record:** one form becomes a four-step workspace. Proforma intake (U16–U20) is Phase 0. Settings and the initial plan (U21–U24) are Phase 2. Plan restyle (U25–U26) is Phase 3, and waits for a plan mockup.
- **Navigation:** role menus change and admin screens group under "Center & Branch Admin" (U5–U8, Phase 1, in parallel).
- **Mobile and verification:** phone layouts and a visual check of every screen (U27–U29, Phase 5).

### 11.2 Phase impact

| Phase | Added by revision 3 | Estimate (one developer) |
|---|---|---|
| 0 Foundations and profile | Design system (U1–U4); intake screen and draft save (U17–U20) | +2.5 weeks (the intake data overlaps C1–C6) |
| 1 Goal library | Navigation and workspace shell (U5–U8) | +1 week, in parallel |
| 2 Monthly cycle and plans | Plan states (U11); directory (U9–U15); settings and initial plan (U21–U24) | +3.5 weeks |
| 3 Month-end progress | Plan restyle and approval (U25–U26) | +1.5 weeks, after the plan mockup |
| 5 Security, UAT and rollout | Phone layouts and visual checks (U27–U29) | +0.5–1 week |

**Net new effort:** about 33–45 developer-days, or 7–9 weeks. **Total:** about 21–26 weeks for one developer, up from 14–17. Two developers can run the design system and the intake alongside the data work.

### 11.3 Corrections to earlier documents

- **UDID format.** `STUDENT_PROFILE_TASKS.md` proposed an 18-character pattern. The intake mockup's sample is 17 characters, and the pattern was never verified. It is now "to be confirmed" (decision D5). Validation stays warn-only.
- **Specialist visibility.** The plan assumed a specialist sees only their own children. The directory mockup shows other specialists' children with their names. This is decision D1 in the UI document, and it must be settled before Phase 2.

### 11.4 Decisions that block Phase 0 or 2

D1 (specialist visibility), D2 (branch on users), D3 (one or several therapists per service), D5 (UDID format), D6 (future-dated admissions) and D11 (plan states). All are in `UI_IMPLEMENTATION_TASKS.md` §7, with recommendations.

### 11.5 Gaps that block design or build

The Monthly Therapy Plan screen, phone layouts for every new screen, the login screen and the Monthly Reports screen. The UI document lists them in §8.
