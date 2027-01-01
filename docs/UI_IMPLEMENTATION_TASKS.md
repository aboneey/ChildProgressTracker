# UI/UX Revision — Changes Required and Task List

Revision 3 of `IMPLEMENTATION_PLAN.md` is based on this document. It covers the new design system, the mockups, and what the current build must change.

## 0. Sources and their limits

| File | What it shows | Used for |
|---|---|---|
| `Children_Directory_Mockup.pdf` | Specialist's home: KPI cards, filters, 8-column roster, row actions, pagination | Specialist dashboard (§4.1) |
| `Student_Proforma_Intake_Mockup-v2.pdf` | Intake form, sections A–D, footer actions | New admission screen (§4.2) |
| `Child_Profile_Settings_Mockup-v4.pdf` | Lead specialist, diagnoses (read-only), tracking cadence, therapist per service | Settings tab (§4.3) |
| `Evolution_CDC_Style_Guide.pdf` | Palette with hex and contrast, buttons, badges, progress bars, nav tabs | Design tokens and components (§3) |
| `evolution_cdc_theme.css` | Colour, radius, font tokens and base component classes | Design system (§3) |

**Limits.** Each PDF was rendered to one image and I read that image. The PDFs store their page structure in compressed streams, so I could not confirm page counts. Every mockup is desktop-only: there are no phone layouts, no login screen, and no Monthly Therapy Plan screen. Section 8 lists these as blocking gaps.

## 1. Summary

The mockups change the app's look and its specialist workflow:

1. **New look.** The current cream-and-green theme becomes the slate-and-blue Evolution CDC theme. Every screen changes, including the admin screens built earlier.
2. **Specialist home becomes a roster.** The current "Dashboard" with Review and Reports placeholders becomes the Children Directory: KPI cards, filters, a table of children, and an action per row that depends on each child's plan.
3. **Child record becomes a four-step workspace.** The single child form splits into Student Proforma (intake), Profile & Therapy Settings, Monthly Therapy Plans, and AI Progress Reports.
4. **Data the mockups need is largely missing.** Parent details, UDID, address, diagnosis selection, plan status, and tracking cadence are not in the schema yet. Several rules the mockups imply conflict with decisions already made (§7).
5. **Two contrast problems.** The style guide's green confirm colour fails for small text. Section 3.3 lists the pairs.

## 2. Gap analysis: current build vs. mockups

| Area | Current build | Required by the mockups |
|---|---|---|
| Palette | Cream background, dark green accent (`globals.css` `:root`) | Slate scale, blue primary, semantic greens/ambers/reds (theme tokens) |
| Font | Segoe UI stack | Helvetica Neue stack |
| Top bar | Light green, brand text, role label, Sign out | Dark slate-900 bar, nav pills, branch-and-role user menu |
| Brand name | "Child Progress Tracker" | "Evolution Child Development Center" (product name to confirm) |
| Navigation | Per-role links: Dashboard, Children, Review, Reports (specialist); Branches, Diagnoses, Therapies, Users (admin) | Children Directory, Monthly Reports, Center & Branch Admin |
| Specialist home (`/`) | Two cards: Review and Reports (placeholders) | Children Directory roster with KPI cards |
| Children list (`/children`) | Cards with search, branch and status filters | Table with 8 columns, service filter, UDID search, pagination, default status Active |
| Add child (`/children/new`) | One form: profile, branch, therapies, therapist choices | Proforma intake (sections A–D) plus a separate Settings step |
| Child page (`/children/[id]`) | Facts panel and edit form | Workspace header (name, admission no., age, branch and status badges) and four tabs |
| Plan page (`/children/[id]/plan`) | Sessions with therapist, focus and goals | Restyled plan with status, progress %, catalogue and custom goal badges, "+ Add Goal" |
| Admin screens | Branches, Diagnoses, Therapies, Users, Goals | Restyle to tokens; group under "Center & Branch Admin" |
| Footer | None | None. The mockups show a disclaimer line, but it is not required (29 Dec 2026) |
| Proforma fields | Not in the schema: father, mother, contact, address, UDID, diagnoses, "Others" text | Required on the intake screen |
| Plan status | Not in the schema | Draft (Setup), Active (%), Rollover Due, Paused |
| Therapist branch | Not in the schema (users have no branch) | Settings filters therapists to the child's branch |

## 3. Design system

### 3.1 Token mapping (current → theme)

| Current variable (`globals.css`) | Value | Replace with | Value |
|---|---|---|---|
| `--bg` | `#f4f1ea` | `--color-slate-50` | `#f8fafc` |
| `--surface` | `#fffdf8` | `--color-white` | `#ffffff` |
| `--ink` | `#1c2422` | `--color-slate-800` | `#1e293b` |
| `--muted` | `#3e4a46` | `--color-slate-600` | `#475569` |
| `--line` | `#e2dbd0` | `--color-slate-300` (cards), `--color-slate-200` (dividers) | `#cbd5e1`, `#e2e8f0` |
| `--accent` | `#1f4d45` | `--color-primary-600` (actions), `--color-slate-900` (top bar) | `#2563eb`, `#0f172a` |
| `--accent-soft` | `#e5efe9` | `--color-primary-50` (active rows and nav) | `#eff6ff` |
| `--accent-ink` | `#f7f4ee` | `--color-white` | `#ffffff` |
| `font-family` | Segoe UI | `--font-family-base` | Helvetica Neue stack |
| Radius 10–12px | — | `--radius-sm` (4px) buttons, `--radius-md` (6px) cards | — |

**Approach.** Import the theme file as a token layer, then point the existing component classes at the tokens. Keep our class names (`topbar`, `manage-table`, `row-actions`) so the admin screens need only colour changes. Do not copy the theme's class names (`.app-header`, `.data-table`) into the app; that would create two systems.

**Density.** The theme uses 12px table text and 7px-padded buttons. Desktop tables may use that density. Phones keep 44px touch targets, and inputs stay at 16px so iOS does not zoom on focus.

### 3.2 Components to build once and reuse

| Component | Used on | Notes |
|---|---|---|
| Dark top bar with nav pills | All pages | Replaces `.topbar` and `.nav` |
| User menu (branch, role, Change my password, Sign out) | All pages | Needs keyboard and Escape handling; a disclosure button, not hover |
| Child workspace header and step tabs | Child pages | Tabs show completed (✓, primary-100), active (primary-600) and later states |
| KPI card | Directory | Four cards; numbers coloured by meaning |
| Status pill / chip | Directory, intake, settings, plan | One component, variants from the badge table (§3.4) |
| Roster table, with cards on phones | Directory | Reuse the admin `ManageTable` pattern |
| Filter bar with reset | Directory | Search, branch, status, service |
| Checkbox chip group | Diagnoses (intake), services | One component for both |
| Service card with therapist select | Settings | Enrolled cards blue; not-enrolled greyed |
| Progress track (10% steps) | Plan | `progress-track` and fills from the theme |

### 3.3 Contrast check (computed from the theme tokens)

| Pair | Ratio | Result |
|---|---|---|
| White on success-600 `#16a34a` (confirm buttons, "Approve & Share", "Save & Create Initial Monthly Plan") | 3.30:1 | **Fails AA for text under 18.66px bold.** The style guide labels it AA Large only |
| White on success-700 `#15803d` (proposed) | 5.02:1 | Passes AA |
| White on primary-600 `#2563eb` | 5.17:1 | Passes AA |
| Slate-600 `#475569` on white (labels) | 7.58:1 | Passes AAA |
| Slate-500 `#64748b` on white (footnotes) | 4.76:1 | Passes AA |
| Slate-500 on slate-100 (paused label) | 4.34:1 | Fails AA for small text |
| Status badge text pairs (primary-800, warning-800, danger-800, success-800, info-700) | 5.17–7.15:1 | Pass AA |

**Change.** Use success-700 for every button that carries white text. Use slate-600 for the paused label. Add a unit test that computes these ratios from the token file, so a future token change fails the build (task U3).

### 3.4 Status and badge mapping

| Meaning | Variant | Colours (theme) |
|---|---|---|
| Enrolment active | `badge-status--achieved` family | success-100 bg, success-500 border, success-800 text |
| Enrolment inactive | neutral | slate-100 bg, slate-400 border, slate-600 text |
| Goal achieved (100%) | `badge-status--achieved`, `goal-card--achieved` | success palette |
| Goal in progress | `badge-status--in-progress` | primary-100 bg, primary-800 text |
| Goal with support | `badge-status--with-support` | warning-100 bg, warning-800 text |
| Plan Active (%) | in-progress variant | as above |
| Plan Draft (Setup) | warning variant | warning-100 bg |
| Rollover Due | `badge-status--rollover-due` | danger-100 bg, danger-800 text |
| Paused | neutral with muted text | slate-100 bg, slate-600 text |
| Branch tag | info variant | info-100 bg, info-700 text |
| Catalogue goal | `badge-goal-catalog` | indigo-100 bg, indigo-800 text |
| Custom goal | `badge-goal-custom` | warning-100 bg, warning-800 text |
| AI draft (later) | `badge-ai-draft` | purple-100 bg, purple-800 text |

**Inconsistency to resolve.** The intake shows selected services in green. The settings screen shows enrolled services in blue. Use one selected state for both (decision D9).

## 4. Screen specifications

### 4.1 Children Directory (specialist home)

**Mockup shows.**
- Title "Admitted Children Roster" and the line "Select a student to open their Monthly Therapy Plan, or register a new admission."
- Primary button "+ New Student Admission", which opens the proforma.
- Four KPI cards: Total active students (64), Active monthly plans for the current month (58 active), Pending initial plan setup (4 drafts), Due for month-end rollover (2 due).
- Filters: search by name, admission no. or UDID; Branch (All Branches); Status (Active); Service (All, 9); Reset Filters.
- Table columns: Adm No. (with UDID), Student name and age (with lead specialist), Center branch, Enrolled services (chips), Status, Plan for the current month (state and %), Action.
- Row actions: "Open Plan →" (active plan), "Setup Plan →" (draft), "Review →" (rollover due), "View Profile" (inactive child).
- Footer: "Showing 1–5 of 64 students" and "< Prev | Page 1 of 13 | Next >" (5 rows per page).

**Required behaviour.**
- KPI definitions (decision D10 to confirm):
  - Total active students: active children in the viewer's scope.
  - Active plans: current-month plans in state Active.
  - Drafts: current-month plans in state Draft.
  - Rollover due: plans whose month has ended without a next-month plan.
- Action rules: inactive child → View Profile. Draft → Setup Plan. Active → Open Plan. Rollover due → Review. Paused → decision D11.
- Chips use `Therapy.shortName`, falling back to the full name when it is blank (decision D12, built).
- Pagination is server-side with `take`/`skip` and a total count. The current list loads everything and cannot do this.
- Search must include UDID, which is not stored yet.
- The admin's "Add a child" button becomes "New Student Admission" for admins and specialists.
- **Visibility conflict (decision D1).** The mockup shows children led by other specialists (for example Rohan Verma, lead Dr. K. Rao). The current rule shows a specialist only their own children.

**Mobile.** Each row becomes a card, as the admin lists already do. The four KPI cards stack in two columns. Filters collapse into a sheet behind a "Filters" button.

### 4.2 Student Proforma (intake)

**Mockup shows.** A header with the child's name and admission no., and Branch and Status badges. Four tabs. Two columns:
- A. Administrative and branch: admission no., date of admission, centre branch (single-select, lists active branches, "auto-populates from Branch Master"), enrolment status (Active / Inactive segmented control).
- B. Child and parent information: student full name, date of birth, calculated age (read-only), father's name, mother's name, contact number, UDID number, residential address.
- C. Medical diagnosis: multi-select chips (16, including "Others"), with an "Others (specify if checked)" text area.
- D. Enrolled services: multi-select cards (9 services), with an "Others (specify service)" text field.
- Note: saving assigns the branch, copies the chosen services into Profile & Therapy Settings, and unlocks the goal tabs in the initial monthly plan (default cadence Monthly).
- Footer summary: "Attapur Branch • 3 Diagnoses • 5 Enrolled Services • UDID Verified", with "Save Proforma Draft" and "Save & Configure Therapy Settings →".

**Required behaviour.**
- A draft save with no required fields except the admission no. and branch. Completing validates everything (new `intakeStatus`).
- Calculated age uses the existing `ageLabel`.
- The diagnosis chip list is the seeded catalogue. "Others" stores free text on the child.
- "UDID Verified" cannot be shown: the app does not verify UDIDs against any register. Show "UDID format OK" or nothing (decision D5).
- The date of admission rule refuses future dates today. The mockup sample is 04-Jan-2027 while today is 26-Dec-2026 (decision D6).
- Every save writes an audit entry (task A2, not yet built).
- Admins and the child's lead specialist can edit the proforma (decision D13).

**Mobile.** A single column. Sections collapse into accordions with a summary line each. The footer buttons become a full-width stacked pair.

### 4.3 Child Profile & Therapy Settings

**Mockup shows.**
- A. Clinical lead and intake summary: a "Filtered by Branch: Attapur Roster" tag, lead child specialist (select), admission date, intake diagnoses (synced, read-only), and tracking cadence (Monthly, MVP default).
- B. Enrolled services and branch therapist mapping: nine service cards. Each enrolled service has one "Therapist" select limited to the branch. Services not enrolled are greyed with "Not enrolled at intake".
- Note: saving unlocks the enrolled services as goal tabs in the initial plan.
- Footer: "Ready for Month 1: Attapur Branch • Monthly Tracking (MVP) • 5 Enrolled Services Mapped", with "Save Settings" and "Save & Create Initial Monthly Plan →".

**Required behaviour.**
- The lead specialist select lists specialists of the child's branch (depends on D2).
- The therapist select lists active therapists of the branch who are qualified for that service (depends on D2 and D3).
- Tracking cadence is stored as `MONTHLY` and read-only in the MVP.
- "Save & Create Initial Monthly Plan" creates the plan for the admission month (decision D7). It blocks if any enrolled service has no therapist (decision D8).
- The step tabs show "✓ 1" once the proforma is complete and "✓ 2" once settings are saved.

### 4.4 Monthly Therapy Plans (restyle and states)

**Mockup shows.** Only components from the style guide: "+ Add Goal", "Open Plan →", "Save Draft", "✓ Approve & Share", "✨ Regenerate AI Draft", the 10% progress bars, goal badges (Achieved, In Progress, With Support, Catalog Goal, Custom Goal), and the "Active / Achieved (100%)" pill. **No plan screen is designed.** Task U25 cannot be finished until one is supplied.

**Required behaviour.**
- Plan states: Draft (created, not approved), Active (approved for the month), Rollover Due (month ended, no next plan), Paused (decision D11).
- Progress percentage for the plan: the mean of goal percentages for reported goals. Unreported goals are excluded, as the earlier plan states.
- Catalogue goals and custom goals are distinguished with badges. The data already has this distinction (`goalId` null means custom).
- "Approve & Share" is shown but only "Approve" is built. Sharing waits for the parent-portal phase (BRD §4.2) (decision D15).
- "Regenerate AI Draft" and the AI Progress Reports tab are out of MVP scope (decision D16).

### 4.5 Admin screens

- Restyle Branches, Diagnoses, Therapies, Users and Goals to the tokens (§3.1).
- Group them under a "Center & Branch Admin" page with tabs, which removes four items from the top bar.
- The table, dialog and row-button components already match the mockups' pattern. Their colours and fonts change, but their structure does not.

## 5. Data and API changes

| Change | Table or model | Reason | Depends on |
|---|---|---|---|
| Parent and contact fields: `fatherName`, `motherName`, `contactNumber`, `address`, `udidNumber` | `Child` | Intake section B | C1 (not built) |
| `intakeStatus` (DRAFT / COMPLETE) | `Child` | Draft save and tab completion | — |
| `otherDiagnosisText`, `otherServiceText` | `Child` | "Others" free text in C and D | — |
| `trackingCadence` (MONTHLY, default) | `Child` | Settings A | — |
| Diagnosis selection | `ChildDiagnosis` (child, diagnosis) | Intake section C | F4 (not built) |
| Branch on therapists and specialists | `User.branchId` (or join) | Settings filters; directory scope | B4 (not decided) |
| Short name for chips | `Therapy.shortName` (built, migration `20261207090000_therapy_short_name`) | Directory chips use "OT", "Behaviour" | — |
| Plan status and approval fields | `MonthlyPlan` (status, approvedById, approvedAt) | Directory states, rollover, approval | J1–J3 (not built) |
| Current-month plan lookup, KPI counts, paged roster | queries in `children/query.ts` | Directory KPIs and pagination | Plan status |
| Audit entries for intake and settings saves | `AuditLog` | Sensitive fields added | A2 (not built) |

## 6. Task list

Sizes are for one developer: **S** ≤ 0.5 day, **M** 1–2 days, **L** 3+ days. ⛔ means a decision in §7 is required first. ✅ means done. ◐ means partly done (see the status note in that section).

### U-A Design system (do first, so new screens are built once)

**Status: done (desktop).** Verified by 369 automated tests and by rendering the login page and a static copy of the directory layout in Chrome at 1440px and 500px wide. Signed-in pages have not been screenshotted, because the sign-in cannot be scripted from here.

**Deviations from the theme, each with a reason:**

| Item | Theme | Used | Why |
|---|---|---|---|
| Input and secondary-button borders | slate-400 (2.56:1) | slate-500 (4.76:1) | WCAG 1.4.11 needs 3:1 for control boundaries |
| Warning KPI number | warning-600 (2.93:1 on the KPI card) | warning-800 (6.51:1) | Fails 3:1 for large text on the card background |
| Desktop table text | 12px | 15px | Readability; the theme's 12px is for dense desktop only |
| Confirm buttons | success-600 (3.30:1 with white) | success-700 (5.02:1) | Fails AA for button text |

**Files:** `src/styles/evolution-cdc-theme.css` (copy of the theme, loaded first), `src/app/globals.css` (palette mapped to tokens), `src/components/shell/` (status helpers, `StatusPill`, `KpiCard`, `ProgressTrack`, `ChipGroup`, `UserMenu`). `UserMenu` is built but not yet in the top bar; U7 connects it. `ChipGroup` is used by U17. The `Disclaimer` footer was built, then removed as not required.

**Maintenance:** the copy in `src/styles/` is what the app loads. `docs/evolution_cdc_theme.css` is the source copy. If the theme changes, update both (or delete the docs copy once the design team confirms the app copy is the master).

**Phone check:** the desktop-first condition is met for U1–U4 only. Narrow views were checked at 500px wide, not 375px. Phone layouts for each screen are still U27.


| # | Task | Size | Depends |
|---|---|---|---|
| ✅ U1 | Add the theme tokens as a layer (`src/styles/evolution-cdc-theme.css`, imported in the root layout). Map the variables in §3.1 and remove the cream palette | M | — |
| ✅ U2 | Font, radius and density: Helvetica stack; desktop table text 12–13px; phone inputs 16px; keep 44px touch targets on phones | S | U1 |
| ✅ U3 | Contrast: success-700 for white-text buttons, slate-600 for muted labels; unit test that computes the §3.3 ratios from the token file | S | U1 |
| ✅ U4 | Shared components from §3.2: top bar, user menu, KPI card, status pill, chip group, progress track | L | U1 |

### U-B Shell and navigation

**Status: U5, U7 and U8 done (desktop); U6 deferred.** Decisions taken: D16 (the fourth step is "Progress Reports"), D17 and D18 as recommended, Review removed from the specialist's menu, Center & Branch Admin kept as admin menu items for now. Verified by 384 automated tests, the production build, and static renders of the top bar and child header at 1440px and 500px.

**Interim choices, to be revisited:**
- Step 2 (Profile & Therapy Settings) links to the settings section of the current child page. It becomes its own page with U22.
- Step 3 (Monthly Therapy Plans) is shown to specialists only. Decided: administrators do not need to see it, so the plan page stays specialist-only.
- Therapists see no tabs at all, because nothing is built for them yet.
- The old `/review` page has been removed. `/reports` still exists as a placeholder for specialists, reachable by address but greyed out in the menu.

| # | Task | Size | Depends |
|---|---|---|---|
| ✅ U5 | Role navigation: Specialist — Children Directory, Monthly Reports (greyed out), no "Review"; Admin — Children Directory, Monthly Reports (greyed out), and the admin screens; Therapist — My children, Observations | S | U4, D18, D16 |
| U6 | *Deferred.* Center & Branch Admin page with tabs (the centre wants the admin screens to stay in the admin menu for now) | M | U4 |
| ✅ U7 | Top bar: centre name as the brand (links home), nav pills on desktop, user menu (name and role, Change my password, Sign out); old header buttons removed | M | U4, D17 |
| ✅ U8 | Child workspace: header with name, admission no., age, Branch and Status badges; step tabs "1. Student Proforma (Intake)", "2. Profile & Therapy Settings", "3. Monthly Therapy Plans", "4. Progress Reports" (greyed out until built) | M | U4, D16 |

### U-C Children Directory (specialist home)

**Status: roster page built; U9 and U13 done apart from the items below; U14 partly done.** Done: branch on therapists (U21 part), specialist-only visibility (U12), plan states with approve, pause and resume (U11), the row actions (U10), and the roster at `/children` with the four KPI cards (scoped like the list), branch, status and service filters, server-side paging (10 rows, 5 on phones), and specialists' `/` redirecting to the roster. Migrations `20261206090000_staff_branch_plan_status` and `20261207090000_therapy_short_name`. The service filter is a dropdown, as in the mockup ("Service: All"). Verified by 419 automated tests, a clean type check and lint, a production build, and the full migration chain applied to a clean Postgres 16 database, with the short-name backfill and constraints checked there. Sign-in cannot be scripted here, so the pages have not been checked in a browser.

**Still open in U-C:**
- Search by UDID (needs U16).
- Plan progress % in the "This month's plan" column. Nothing stores goal progress yet, so only the plan state is shown.
- Phone filter sheet. Filters stack on phones; they do not collapse behind a "Filters" button.

- An administrator must set a branch for each existing therapist (two are unset today). Until then they cannot be assigned to a child.

**Known gap:** a branch used only by therapists can still be deleted in the screen; the database refuses it, and the message says children belong to it. The message should mention therapists too.

| # | Task | Size | Depends |
|---|---|---|---|
| ◐ U9 | Roster page replacing `/` for specialists and `/children`: title, New Student Admission button, KPI row, filter bar, 8-column table with phone cards, server-side pagination (page size D14) | L | U4, U12 |
| ✅ U10 | Row action rules as a pure function, with tests for every state in §4.1 (`src/server/plans/states.ts`) | S | U11 |
| ✅ U11 | Plan state model (Draft, Active, Paused) and rules, with rollover due derived; approve, pause and resume actions on the plan page; migration | M | J1–J3, D10, D11 |
| ✅ U12 | Visibility rule (D1): specialists see their own children (`childScope`, tested) | S | D1 |
| ✅ U13 | KPI queries for the four cards, scoped like the roster | M | U11, U12 |
| ◐ U14 | Search by UDID and filter by service. Service dropdown done (one service; a child matches if enrolled in it); UDID search open | S | C1, U9 |
| ✅ U15 | Chips use `Therapy.shortName` (seeded from the mockup: OT, Behaviour, Speech, Autism, ADL). The admin therapy form sets it; blank falls back to the full name; the full name is the hover text | S | D12 |

### U-D Student Proforma (intake)

**Fix:** "Save & Configure Therapy Settings" now goes to Profile & Therapy Settings (`/children/[id]/settings`) after a complete save, with the notice "Proforma complete.". "Save Proforma Draft" stays on the proforma. Checked against Postgres and by the test suite.

**Setup screen (step 3a) built:** a draft plan opens the setup view at `/children/[id]/plans/[month]`, with one tab per enrolled service. Goals are grouped by service, as the goal list is; the mockup's category headings are not used, because goals have no categories. Each tab shows the service's catalogue as searchable cards in two columns, with the number of goals added in its heading, and an "Add custom goal" button that opens a text box for one goal. A card has "+ Add", or "✓ Added" with a separate "Remove" button; custom goals appear as added cards marked Custom. There is no separate list of chosen goals, and baselines and the 10% step are not shown here (project owner, 1 January 2027). It saves through the existing `savePlan` rules. The focus note was removed (migration `20261231090000_remove_plan_focus`; no session had a focus note when it was dropped). Activation needs a therapist for every enrolled service (kept from the approval rule, so D8 applies to creating the plan only). The setup screen lists the services without a therapist as you change choices, and Activate refuses with a message that names them; checked by a database run of both outcomes. Checked by a server render and 546 automated tests.

**Tracking view (plan step 3) built:** an active plan at `/children/[id]/plans/[month]` shows the tracking view. Per goal: the percent in 10% steps, a status derived from it (thresholds from the setting), a specialist note (closed until "Add note" is pressed; a saved note shows as text), and a progress bar. Each change is saved as it is made, one audit entry (`plan.progress`) per change, and only when the value changed. The overall average and goals-achieved count update on screen. Goals can be added or removed until the month is locked, through "+ Add / Remove Goals" (`saveActiveGoals`), which keeps every goal that stays, with its progress. A paused plan is read-only. Only the child's specialist records progress. Verified by 562 automated tests, a database run covering saves, refusals, audit entries and kept progress, and a server render. Not yet clicked through in a browser.

**Month-end rollover (plan step 4) built:** "Finalise month and roll over" on an active plan opens the review at `/children/[id]/plans/[month]/rollover`. Goals below the Achieved threshold carry forward, with the month's percent as the new baseline. Achieved goals graduate unless kept. A goal with no reported progress carries forward with the baseline it had, and the review warns about it. For each graduated catalogue goal, the next active goal in that service's catalogue order is suggested and ticked, as in the mockup; the order of the admin goal list therefore matters. Confirming locks the month (`LOCKED`, migration `20270101090000_plan_lock`) and opens the next month as a draft, in one transaction. An existing draft keeps its goals and the carried goals are added; an activated next month is left alone; an inactive child's month is only locked. A paused plan must be resumed first, and a blank plan cannot be created while an earlier month is unfinalised. A locked month cannot be reopened. Also fixed: saving a draft keeps goal baselines; plan save, activate, pause, resume and lock are audited; a service added on the proforma reaches this month's and later open plans the next time the proforma is saved. Verified by 575 automated tests, a production build, checks against Postgres 16 (including saves racing a lock), and a click-through in Chromium at desktop width.

**Progress reports (plan step 5), first part built:** `/children/[id]/reports/[month]` for each locked month, from the "4. Progress Reports" tab and the locked plan. The report has two parts. Its results (names, goals, percents, averages) are copied from the locked month and cannot be edited. Its wording (highlights, how each service went, next month, activities at home) starts from a first draft put together by fixed rules in `src/server/reports/text.ts`, not by an AI service, and can be edited. Leaving a field saves it. The specialist's goal notes are shown beside the editor and never go into the report. Approving saves and approves in one step; the database then refuses any change (migration `20270102090000_progress_reports`), and a correction opens a new version. Only an approved report has a PDF (`pdfkit`, Noto Sans in `assets/fonts`, Latin letters only), and each download is audited. Differences from the mockup: no PDF of a draft, no tone choice, one section per service, and approving does not send anything to parents. Still to do: how parents receive the report, access for administrators, and the Monthly Reports list. Verified by 595 automated tests, a production build, checks against Postgres 16, and a click-through in Chromium.

**AI draft (plan step 5, second part) built:** "Write with AI" on the report page, shown when `ANTHROPIC_API_KEY` is set (`src/server/reports/ai.ts`, Claude Opus 5.6). The centre agreed to send goal results to Anthropic without anything that identifies a child (project owner, 29 December 2026). `ai-request.ts` builds the message from service names, catalogue goal titles and results only; goals typed for one child go as placeholders, and specialist notes are never sent. An answer is refused when it states a percent, uses an unknown placeholder, or does not match the report's services. The report keeps the name of the model that wrote its draft (migration `20270103090000_report_ai_model`). Verified by 603 automated tests and a click-through in Chromium against a stand-in for Anthropic; not yet run against the real service.

**Decision:** AI-written progress reports are in the first release (project owner, 29 December 2026). This replaces the "out of MVP" part of D16.

**Therapist qualifications (admin):** the therapy add and edit dialogs have a checklist of therapist accounts, "Therapists qualified for this therapy". Saving makes exactly the ticked therapists qualified, in the same transaction, and the audit entry records the before and after set. A deactivated therapist can't be newly added, but one already qualified can be unticked. Unticking does not remove a therapist from a child they already work with. Verified by 554 automated tests and a database run of add, edit and the refusal.

**Status: U16 to U20 built, and U21 and U22.** U19 is done: the admission number is generated (D4), future-dated admissions are allowed (D6), the UDID check only warns, and contact numbers are checked. Verified by 519 automated tests and database checks for the generated numbers, the future-dated admission, and the database refusing a repeated number. U20: the line under the form (branch, diagnoses, enrolled services, and "UDID format OK" or "UDID format needs checking") reads the form's current values as the person types (`src/server/children/intake-summary.ts`, shown in `intake-form.tsx`). It never says "verified", because the app only checks the UDID's layout. Verified by 488 automated tests, a production build, and a server render showing the line for a filled-in form. U17: the new-admission page (`/children/new`, titled "New Student Admission") and the proforma section of each child's page (`/children/[id]#proforma`) use `src/app/(portal)/children/intake-form.tsx`. Sections A to D sit in two columns on desktop and one column on phones, with collapsible sections. Diagnoses and services use the checkbox chips from §3.2, not cards. Each "Others / specify" choice (in C and D) shows its text box only when ticked; a ticked choice with no text is kept and must be described before a complete save. Administrators and the child's specialist see the form; therapists do not. The old combined form stays under "Profile & Therapy Settings" until U22. Verified by 480 automated tests, a production build, and a rendered check of the desktop layout. The phone layout was not checked at a real phone width: headless Chrome will not render narrower than about 500px, so that check is part of U27. The diagnosis usage count now counts the children who carry each diagnosis, so an in-use diagnosis cannot be deleted. Earlier U18 notes: U18: `src/server/children/intake.ts` (rules), `intake-write.ts` (one transaction: child, diagnoses, services, encryption, UDID hash, audit entry `child.intake.draft` or `child.intake.complete`) and `intake-actions.ts` (`saveIntake`, role check, access check). Verified by 474 automated tests and by 20 checks against Postgres (save, encryption, duplicate UDID, guards, redaction, rollback). Decisions taken (confirmed by the project owner: the columns stay required, and the complete rules below apply):
- A draft needs admission number, branch, name, date of birth, date of admission and lead specialist. The database requires all of these on every child, so a draft cannot be saved with only the admission number and branch (the mockup's rule). Changing that needs nullable columns (a migration).
- A complete record also needs a parent or guardian name, a 10-digit mobile number (starting 6 to 9, optional +91), a diagnosis, and a service or an "Others" description.
- "Others" for services is free text on the child, with no enrolment row, because the built-in Others therapy cannot be enrolled. For diagnoses, Others is a real row and needs its text.
- A service with a therapist, or a branch change with a therapist assigned, is refused until the therapist is removed (Settings is not built yet).
- A UDID that is already on another child is refused. A UDID with the wrong layout only warns. Migration `20261208090000_child_proforma_fields`. Decisions taken: the UI doc's column names; `intakeStatus` defaults to DRAFT, so existing children start as DRAFT; UDID, contact number and address are encrypted at rest (C9), with AES-256-GCM in `src/server/children/field-crypto.ts`, keyed by `FIELD_ENCRYPTION_KEY`. Parent names, the "Others" text and the diagnosis links are stored as plain text. Verified by 426 automated tests, a clean type check and lint, and the full migration chain applied to Postgres 16 with no drift from the schema.

**Still open for this section:**
- Role-based field visibility (C7): not decided. The encrypted fields are readable by any code that has the key, so the screens must still hide them from therapists.
- UDID search (U14) uses `udidHash` for exact matches only (built in migration `20261208100000_child_udid_hash`). Partial UDID matches are not possible. The search box wiring is still open.
- The key must be backed up outside the database. Losing it makes UDID, contact number and address unreadable.
- UDID layout check is built (`src/server/children/udid.ts`, warn only, with the birth-year check against the date of birth). The checksum method is still unknown, so it is not checked. The form (U17/U19) must show the warning and label a fitting value "format OK".
- Admission number format (D4) is still open.

| # | Task | Size | Depends |
|---|---|---|---|
| ✅ U16 | Schema and migration: parent and contact fields, UDID and address (encrypted), `intakeStatus`, `otherDiagnosisText`, `otherServiceText`, `ChildDiagnosis`, `trackingCadence` | M | D4, D5 |
| ✅ U17 | Intake screen: sections A–D, two columns on desktop, one column with accordions on phones; branch select from active branches; enrolment segmented control; diagnosis chips; service cards | L | U4, U16 |
| ✅ U18 | Draft save (minimal validation) and complete save (full validation), with an audit entry | M | U16, A2 |
| ✅ U19 | Admission number rule (typed or generated, D4), date-of-admission rule (D6), UDID format check (warn only, D5), contact validation | S | D4, D5, D6 |
| ✅ U20 | Summary footer: branch, diagnosis count, service count, "UDID format OK" | S | U17 |

### U-E Profile & Therapy Settings

**Status: U21, U22 and U23 built.** U23 is verified by 528 automated tests, a production build, and 10 database checks (the plan for the admission month, one session per service, the therapist per session, no therapist allowed, no second plan, the audit entry, and a refused plan undoing the settings).

**Known gap for the directory (U9/U13):** the "This month's plan" column and the "Setup plan" action look at the current month only. A child whose initial plan is for a later admission month shows "Setup plan" for the current month, which would create a second plan. This needs a decision before the directory is changed.

**Earlier note:** U21 and U22 built. Verified by 503 automated tests, a production build, 12 checks against Postgres (access follows the therapists, a removed therapist loses access, the lead specialist changes, one audit entry per save, a failed save changes nothing), and a rendered check of the desktop layout.

**Open:**
- Lead specialist choices are all active specialists. Filtering them by branch (D2) needs a branch on specialists, which they do not have.
- `saveChild` (`src/server/children/actions.ts`) has no screen left, but it is still a server action with tests. Remove it and its tests in a cleanup step.
- Saving with a service that has no therapist is allowed; U23 blocks the initial plan until every service has one (D8).
- The phone layout is part of U27.

| # | Task | Size | Depends |
|---|---|---|---|
| ✅ U21 | Therapist branch (`User.branchId`): set on the Users screen, required for therapists, cleared for other roles; the child form offers only therapists in the chosen branch, and the server enforces it | M | D2 |
| ✅ U22 | Settings screen at `/children/[id]/settings`: lead specialist, admission date and cadence (read-only), read-only intake diagnoses, one therapist per enrolled service (D3), greyed-out services not enrolled, and the next-step note. Saved by `saveSettings` (`settings-actions.ts`, `settings-write.ts`, `settings.ts`): access follows the therapists, one audit entry `child.settings.save`. The old combined form (`child-form.tsx`) is removed from the child page; `saveChild` is kept for now (see below) | L | U17, U21, D3 |
| ✅ U23 | "Save & Create Initial Monthly Plan": saves the settings and creates the plan for the admission month (D7), one session per enrolled service, with the therapist chosen for it or none (D8). Only the child's specialist can create it. Both happen in one transaction, and the plan creation is audited (`plan.create`). The plan page shows the month in its address, and the create button is shown for the current month only | M | U22, U11 |
| ◐ U24 | Step-tab completion from data: proforma complete and settings (every enrolled service has a therapist) done; the plans step is open | S | U8, U18, U23 |

### U-F Monthly Therapy Plans (restyle and states)

| # | Task | Size | Depends |
|---|---|---|---|
| U25 | Restyle the plan page to the style guide; add status, progress %, catalogue and custom badges, "+ Add Goal", Save Draft | L | U4, plan mockup (§8), D11 |
| U26 | Approve action with status change and approver recorded; "Approve & Share" hidden until D15 | M | U11, D15 |

### U-G Accessibility, mobile and verification

| # | Task | Size | Depends |
|---|---|---|---|
| U27 | Phone layouts for every new screen (none are supplied) | M | designs (§8) |
| U28 | Disabled-button reasons shown as text on phones, not only as hover titles (touch devices have no hover) | S | U4 |
| U29 | Visual check of each screen on desktop and phone against the mockups, with a checklist | M | U9–U25 |

**Effort.** U-A 6–8 days · U-B 5–6 · U-C 9–11 · U-D 9–11 · U-E 6–8 · U-F 5–7 · U-G 3–4. Total 43–55 developer-days (about 9–11 weeks for one developer). About 10 days overlap with work already planned (C1–C6 and K5), so the net new effort is about 33–45 developer-days.

## 7. Decisions needed

| # | Question | Recommendation | Why it matters |
|---|---|---|---|
| D1 | **Decided: own children only for specialists** (admins see all). **Who does a specialist see?** The mockup lists other specialists' children with their lead's name. The current rule and BRD FR-01.3 show a specialist only their own children. | Own children only for specialists; admins see all. If the centre wants a whole-centre roster, show other children read-only with no actions and no lead name | Changes the directory query, the privacy position and the KPI counts |
| D2 | **Decided: therapists are tied to one branch; specialists work across branches.** **Are specialists and therapists tied to one branch?** The settings screen says "Filtered by Branch". | Yes for therapists. Specialists may work across branches; the lead select filters by branch | Needs `User.branchId` (B4) |
| D3 | **One therapist per service, or several?** The mockup has one select per service. The current model allows several therapists per therapy. | One therapist per service in the UI; keep the data model so several can be added later | Changes the settings screen and pairing rules |
| D4 | **Decided: generated as ECDC-<year>-<sequence>, for example ECDC-2027-014; "/" is not used.** The sequence counts up across both branches for each year. Question: **Admission number: typed or generated?** The mockup shows "ECDC-2027-014". | Typed, validated for uniqueness, to match the centre's register | Affects U19 |
| D5 | **UDID format (project owner's standard).** Eighteen characters: state code (2 letters, for example `MH`, or 2 digits, for example `27`), district (2 digits), CMO (1 digit), disability type (2 digits), year of birth (4 digits), running number (6 digits), checksum (1 digit). The mockup sample `TS141022022004819` has 17 characters: it has no checksum digit. Its year (2022) fits the age shown for Aarav Sharma. The checksum method is not given, so only the layout can be checked. The UDID is unique per child, which the database can only enforce on a keyed hash, not on the encrypted value (see U14). "UDID Verified" implies a check the app cannot make. | Warn only; check the layout; label "format OK", not "verified"; the mockup sample is taken as truncated (owner's assumption); the checksum method is still to be confirmed | Validation and wording |
| D6 | **Decided: future-dated admissions are allowed.** The limit is the end of next year. Question: **Future-dated admissions.** The mockup admission is 04-Jan-2027; today is 26-Dec-2026. The current rule refuses future enrolment dates. | Allow an admission date up to the end of the next month, or decide that intake happens on or before the day of admission | Changes validation and the first plan month |
| D7 | **Decided: the initial plan covers the admission month.** Question: **Which month is the initial plan?** The mockup says "Ready for Month 1" and the roster shows a January 2027 plan for an admission in January. | The admission month | Affects U23 and the KPIs |
| D8 | **Decided: the initial plan can be created before every service has a therapist.** Question: **Must every enrolled service have a therapist before the initial plan is created?** The mockup says "Assign an Attapur therapist per active service". | Block the plan until every service has a therapist | Affects U23 |
| D9 | **Selected colour.** Services are green on the intake and blue on settings. | One selected state across the app: primary-600 selected, slate-300 unselected | Consistency |
| D10 | **Decided: the §4.1 definitions.** **KPI definitions** for active plans, drafts and rollover due (§4.1). | Use the definitions in §4.1 | Needs U11 |
| D11 | **Decided: plans can be paused by the specialist.** Draft, Active (approved), Paused; rollover due is derived. **Plan states and transitions.** Is there a Paused state, who sets it, and what happens to the plan? | Paused set by the lead specialist; no new plan while paused | Drives directory actions and KPIs |
| D12 | **Decided: a new `Therapy.shortName` field**, not the existing `Therapy.code`. Chips: "OT", "Behaviour", and so on. The mockup shows "ADL" for one child and "ADL training" for another, so the seed uses "ADL". `Therapy.code` is still on the therapy form and could be removed later. | Built: admins edit `shortName`; blank falls back to the full name | Done (U15) |
| D13 | **Who edits the proforma after admission?** | Admins, and the child's lead specialist for sections B–D | Access rules |
| D14 | **Decided: 10 rows per page on desktop, 5 on phones.** **Page size.** The mockup shows 5 rows per page. | 10 rows on desktop, 5 on phones; confirm | Pagination |
| D15 | **"Approve & Share".** Sharing is deferred to the parent-portal phase (BRD §4.2). | Show "Approve" only; add sharing later | Scope of U26 |
| D16 | **Progress Reports tab and "Regenerate AI Draft".** Decided: the tab stays, named "4. Progress Reports". AI Draft features stay out of MVP *(replaced 29 December 2026: AI-written reports are in the first release)*. AI is optional in BRD §8.3 and requires approval for external processing (NFR-16). | Out of MVP; show the tab as "Later" | Scope of U8 and U25 |
| D17 | **Brand name and role labels.** The mockups say "Evolution Child Development Center" and "Lead Specialist"; the app says "Child Progress Tracker" and "Child Specialist". | Use the centre's name for the product name; keep "Child Specialist" as the role and "Lead specialist" for the child-level field | Labels across the app |
| D18 | **Admin link in the specialist's nav.** The directory mockup shows "Center & Branch Admin" for a specialist. | Admins only | Access and nav (U5) |
| D19 | **Progress scale.** The mockups show Achieved (100%), In Progress (60%) and With Support (40%). They do not show Emerging or Not started. The scale is still open from earlier. | Confirm which statuses exist; the mockups suggest three plus Achieved | Badges and plan progress |
| D20 | **Login screen design** (not supplied). | Same palette and centred card | U4 |

### 7a. Plan screens (three mockups)

Mockups: `Initial_Monthly_Therapy_Plan_Mockup-v3.pdf` (setup), `Active_Monthly_Tracking_Mockup.pdf` (tracking), `Month_End_Rollover_Modal_Mockup.pdf` (rollover). Each is one page.

**Decided by the project owner:**
- Use "Activate" for approving a draft plan, and "Lock" for making a month read-only at rollover.
- Use "Progress Report" (not "AI Progress Report"); AI drafts stay out of MVP (D16).

**Decided by the project owner:**
- **Routes (accepted):** `/children/[id]/plans/[month]` (month as YYYY-MM). It shows the setup view for a draft, the tracking view for an active plan, and a read-only view for a locked month. `/children/[id]/plans/[month]/rollover` opens the rollover modal. This replaces `/children/[id]/plan?month=`, which silently falls back to the current month when the month is missing, and gives each month a bookmarkable address.
- **Progress entry:** for each goal, a percent in 10% steps (0 to 100), a specialist note, and a status derived from the percent. Changes are saved as they're made (debounced), with one audit entry per save. Plan progress is the mean of reported goal percents, and goals achieved is the count at 100%, as the existing plan rule already says.
- **Storage:** per plan goal, a baseline percent, the reported percent (null until reported), a note, and who reported it and when.

- **Status is derived from the percent:** 100% is Achieved, 50 to 99% is In Progress, below 50% is With Support. These thresholds are configuration that an administrator can change later; the screen to change them is not built yet. The status dropdown in the mockup is read as a display, not a choice.
- **Adding and removing goals** on an active plan is allowed until the month is locked.
- **Progress is recorded by the child's specialist only.** Recording by therapists is deferred; the access rules stay as they are.
- **Autosave is kept.** The "Save Progress Update" button is not needed, because each change is saved as it is made.
- Plan content (goals, therapists) and progress entry are separate: progress stays editable while the plan is active, and only locking stops it.
- Plan-screen content (goals and therapists) and progress entry need separate permissions: progress stays editable while the plan is active, and only locking stops it.

**Step 1 built (data):** per plan goal, a baseline percent, the reported percent, a note, and who reported it and when (migration `20261230090000_plan_goal_progress`). Percents are steps of 10 from 0 to 100; the database refuses anything else, and a note over 1000 characters. Status is derived from the percent with the thresholds in `src/server/plans/progress.ts`. The thresholds are read from the setting `plan.progressThresholds` and fall back to 100% Achieved, 50% In Progress when missing or invalid. Plan progress is the mean of reported goals, and goals achieved is the count at the Achieved threshold. Verified by 537 automated tests and database checks (defaults, the refusals, the stored thresholds), with no drift from the migrations.

**Step 2 built (routes):** the plan is at `/children/[id]/plans/[month]` (month as YYYY-MM). An address that is not a real month is not found. The step tab and the roster open `/children/[id]/plans`, which goes to the child's most recent plan, or to the current month when the child has no plan. The plan actions and Settings return to the plan's own month. The roster's "Setup plan" state is still derived from the current month only, so a child whose first plan is for a later month is labelled "Setup plan" while the link opens that plan; the directory state rules need a decision (see the roster gap above). The old `/children/[id]/plan?month=` address redirects. The plan screen uses the decided wording: "Activate plan" and "Save Draft". The view still switches on status only: a draft shows the editing form and an active or paused plan shows the read-only list. The dedicated tracking view and the read-only locked view come with steps 3 and 4. Verified by 543 automated tests and a production build.

## 8. Gaps that block design or build

1. **Monthly Therapy Plan screen** (desktop and phone). Needed for U25 and U27.
2. **Phone layouts** for every new screen. The mockups are desktop only.
3. **Login screen** and the **Monthly Reports** screen, which appears in navigation.
4. **Single-page confirmation.** I could only confirm the first page of each PDF (§0).
5. **Official UDID format** (D5).

## 9. Risks

| Risk | Mitigation |
|---|---|
| Rebuilding screens twice if the design system lands late | Do U-A first; no new screen before U4 |
| The directory exposes children across specialists (D1) before the rule is agreed | Ship U9 behind the own-children rule; change only after D1 |
| A specialist sees data they should not, through the roster | Visibility in the query, tested (U12) |
| Plan states and KPIs disagree | One state function (U11) used by the directory, the plan page and the KPIs |
| Green confirm buttons fail contrast | U3 changes the token and adds a test |
| Mockup values conflict with current validation (UDID length, future admission dates) | Resolve D5 and D6 before U19 |

## 10. Build order

1. U1–U4 design system.
2. Decisions D1, D2, D3, D5, D6 (blockers for the directory, settings and intake).
3. U16 data model; U21 branch on users.
4. U11 plan states; U10 action rules; U12 visibility.
5. U9 and U13 directory (roster and KPIs); U14 and U15 search, filters and chips.
6. U17–U20 intake.
7. U22–U24 settings and initial plan.
8. U25–U26 plan restyle and approval, once the plan mockup exists.
9. U5–U8 navigation and workspace shell, which can run in parallel from step 1.
10. U27–U29 phone layouts and verification.
