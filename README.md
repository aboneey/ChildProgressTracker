# Child Progress Tracker

Mobile-friendly portal for weekly child-development observations and monthly reports. Sign-in uses a password and a server session. Authenticator codes are deferred.

## Run locally

Docker is required.

```bash
docker compose up --build
```

- Portal: http://localhost:3000
- Health: http://localhost:3000/api/health

Local accounts created on first start, from `docker-compose.yml`:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | admin@center.local | local-admin-pass |
| Therapist | staff@center.local | local-staff-pass |
| Child Specialist | specialist@center.local | local-specialist-pass |

A session ends after 30 minutes without activity, or after 12 hours. These passwords are for the local stack only.

Stop with `docker compose down`. The database volume is kept. `docker compose down -v` deletes local data.

The service worker caches the app shell (scripts, styles, icons, and the offline page). Pages and `/api` responses are always loaded from the server.

## Administrator screens

### Branches (`/admin/branches`)

Administrators manage the center locations offered when a child is enrolled. Sign in as an administrator, then choose **Branches** in the navigation or on the dashboard.

- **Add** a branch by name. Names are unique, ignoring capital letters and extra spaces.
- **Rename** a branch with the name box on its card.
- **Deactivate** a branch to hide it without losing it, and **Activate** it again later.
- **Delete** a branch with "Delete this branch". This works only when no child belongs to it. A branch that children belong to can be deactivated but not deleted, so their records keep a branch.
- The **last active branch** cannot be deactivated or deleted, so there is always somewhere to enroll a child.

Only signed-in administrators can open this screen or use its actions. Signed-out visitors are sent to sign-in. Therapists and child specialists are shown "Not allowed".

### Diagnoses (`/admin/diagnoses`) and Therapies (`/admin/therapies`)

The same table layout as Branches. Each row has Edit, Activate or Deactivate, and Delete, with Add new at the top right.

- A diagnosis has a name and an optional short form, for example ASD.
- A therapy has a name, an optional short form, a type (therapy, education or training) and a "takes monthly goals" setting. Special school and vocational training are seeded with goals switched off.
- Names and short forms are unique, ignoring capital letters.
- The **Others / specify** row in each list is built in. Children's free-text answers are kept against it, so it cannot be edited, deactivated or deleted.
- An entry that children use can be deactivated but not deleted. The Diagnoses list shows how many children use each entry. The Therapies list does not show a children column; a therapy that children are enrolled for still cannot be deleted, and its Delete button says why. Usage counts stay at zero until children are linked to diagnoses (task F4).

The center's two branches, Attapur and Shamshabad, are created the first time the app starts. After that the list belongs to the administrators: the app never re-adds a branch that was deleted, never renames one, and never reactivates one that was deactivated.

Each child belongs to one branch. A branch that children belong to can be deactivated but not deleted, and the count on each card is the number of children in it.

### Children and branches (`/children`)

- Every child has a branch, chosen on the child form. Only active branches are offered, plus the child's current branch if it has been deactivated.
- Existing children were assigned to **Attapur** when this was added. Correct any that belong to Shamshabad on their child page.
- The children list has a **Branch** filter beside Search and Status. Each row shows the child's branch. The same filter is available on `/api/children?branch=<id>`.

### Therapies (`/admin/therapies`)

Administrators add, edit, deactivate and delete therapies here. The screen does not show or change therapists.

- A therapy has a name, an optional short form, a type (therapy, education or training) and a "takes monthly goals" setting.
- A therapy that children are enrolled for, or that has qualified therapists, cannot be deleted. Its Delete button says why. Deactivate it instead.
- **Goals** on each therapy opens that therapy's goal list (administrators only). Add, edit, retire and delete goals there. A goal that a plan has used can be retired but not deleted, so the plan keeps its wording. A therapy that takes no goals shows Goals greyed out.
- The starting lists come from the centre's therapy plan document (`docs/PDF Reader_Evolution therapy plan.docx`): Physiotherapy, Occupational therapy, Behaviour therapy, Speech therapy, ADL training (the document's "Self help skills") and Remedial teaching (its "Academics"). They are added once, on the first start. Autism therapy has no list yet. Deleting a starting goal does not bring it back on restart.
- Therapist accounts are created and deactivated on **Users**. Choose the role **Therapist** there.

### Child enrolment and therapists

The child form (`/children/new` and a child's page, for administrators and for the child's specialist) asks which therapies the child is enrolled for, then which therapists work with the child.

- Tick a therapy, and the therapists **qualified** for it appear beside it. Choose the therapist who will work with the child on that therapy. Which therapists are qualified for a therapy is held in the database and is not yet managed in the app.
- A therapist can cover more than one of the child's therapies.
- Unticking a therapy also clears the therapist chosen for it.
- A therapist already chosen for a therapy stays on the list, even if they are no longer qualified, until an administrator unchooses them.
- The server checks every choice again on save: the therapy must be one the child is enrolled for, and a new therapist must be active and qualified for that therapy.
- A child specialist can enrol a child, which makes them that child's specialist, and edit the records of children they are the specialist for. They cannot hand a child to another specialist; only an administrator can change a child's specialist.
- A child's access is derived from these choices. A therapist who is not chosen for any therapy loses access when the child is next saved, and the form warns about them first.

### Therapy plans (`/children/<id>/plan`)

A child's specialist creates and edits that child's therapy plan for the current month. Administrators and therapists cannot open it.

- **Create plan** makes one session for each therapy the child is enrolled for. A session's therapist is filled in when exactly one therapist works with the child on that therapy; otherwise it is chosen.
- Each session has a therapist and a focus note of up to 1000 characters. The therapist must be one who works with the child on that therapy.
- Saving checks every session together. If a session was added or removed while the page was open, nothing is saved and the page asks you to reload.
- Each session has a set of goals: add goals from the list for that therapy, and use **Add custom goal** to type any others, one at a time. A goal from the list can be placed in one session of the month only.
- A goal that is typed in is kept as text for that plan only; it does not join the list.
- The plan is a draft that can be changed at any time. **Approval is not built yet.**

### Progress reports (`/children/<id>/reports/<month>`)

A child's specialist writes a report for parents from a locked month, edits it, approves it and downloads the PDF. The results come from the locked month and cannot be edited.

**Write with AI** appears when `ANTHROPIC_API_KEY` is set for the app (in `.env` beside `docker-compose.yml`, never in git). Without it, the first draft is put together from the results by fixed rules.

- The model is Claude Opus 5.6. Anthropic keeps requests to it for 30 days.
- Sent: service names, catalogue goal titles, and each goal's result. The child is `[CHILD]`.
- Never sent: names of the child, family or staff, date of birth, age, admission number, branch, month, and specialist notes. A goal typed for one child is sent as a placeholder such as `[G2]`, and its wording is put back on this server.
- `src/server/reports/ai-request.ts` decides what is sent, and its tests check it.
- An AI draft is only a draft: nothing reaches a PDF until the specialist approves it.

## Tests and checks

```bash
npm test                       # unit tests
npx tsc --noEmit -p tsconfig.json   # type check
npm run lint                   # lint
```

`npm test` needs no database. The list actions (branches, diagnoses, therapies) are tested against an in-memory stand-in for the database that enforces the same unique-name and single-"Others" rules as the real one. Server actions are tested with the database, sign-in guard and redirects replaced by fakes, so the tests show who may call each action and what it writes, but they do **not** exercise real SQL. The database rules in `prisma/migrations` (unique names ignoring case, the single "Others" row, and so on) have not yet been run against a live PostgreSQL in automated tests.

The tests run on Node's built-in test runner. Because the app is written for a bundler, `src/test-support/alias-loader.mjs` teaches the runner three things the bundler already does: the `@/` import alias, imports without a file extension, and `next/...` imports. It is used only by `npm test`. Two limits follow from the runner: it cannot load `.tsx` files, so page components are checked by reading their source rather than rendering them, and test files cannot use TypeScript constructor parameter properties (`constructor(readonly x: string)`).

The tests were written and run on Node 26. The Docker image uses Node 22, and the project does not pin a Node version for local use. If `npm test` fails on an older Node with an error about `mock.module` or `register`, upgrade Node first.

## Starting data

The first start seeds three administrator-managed lists from the center's student proforma: branches, medical diagnoses, and therapies (`prisma/catalogue-data.ts`). The seed runs on every container start but changes nothing once it has run, so administrators' edits always win. Each seeded row has a permanent internal `key`, so renaming a row never makes the seed create a second copy.
