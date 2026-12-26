import assert from "node:assert/strict";
import test from "node:test";
import { goalKey } from "../src/server/goals/rules.ts";
import { GOAL_SEEDS } from "./goal-data.ts";
import { GOALS_SEEDED_KEY, seedGoals } from "./seed-goals.ts";

const CATALOGUE_THERAPY_KEYS = new Set([
  "physiotherapy",
  "occupational-therapy",
  "behaviour-therapy",
  "speech-therapy",
  "autism-therapy",
  "remedial-teaching",
  "adl-training",
  "special-school",
  "vocational-training",
]);

test("every section of the document is mapped to a therapy in the catalogue", () => {
  for (const seed of GOAL_SEEDS) {
    assert.ok(CATALOGUE_THERAPY_KEYS.has(seed.therapy), `${seed.therapy} is not a catalogue therapy`);
  }
  assert.deepEqual(
    GOAL_SEEDS.map((seed) => seed.therapy),
    ["physiotherapy", "occupational-therapy", "behaviour-therapy", "speech-therapy", "adl-training", "remedial-teaching"],
  );
});

test("the document's counts are kept: physiotherapy 20, occupational therapy 30", () => {
  const count = (key: string) => GOAL_SEEDS.find((seed) => seed.therapy === key)?.goals.length;
  assert.equal(count("physiotherapy"), 20);
  assert.equal(count("occupational-therapy"), 30);
});

test("no therapy has the same goal twice once case and punctuation are ignored", () => {
  for (const seed of GOAL_SEEDS) {
    const keys = seed.goals.map(goalKey);
    assert.equal(new Set(keys).size, keys.length, `${seed.therapy} repeats a goal`);
  }
});

test("every goal is a non-empty title within the length limit", () => {
  for (const seed of GOAL_SEEDS) {
    for (const goal of seed.goals) {
      assert.equal(goal, goal.trim(), goal);
      assert.ok(goal.length > 0 && goal.length <= 200, goal);
    }
  }
});

// A small stand-in for the parts of Prisma the seed uses.
function fakeDb(options: { therapies: { id: string; key: string }[] }) {
  const settings = new Map<string, string>();
  const goals: { therapyId: string; titleKey: string }[] = [];
  const tx = {
    systemSetting: {
      async findUnique({ where }: { where: { key: string } }) {
        return settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null;
      },
      async create({ data }: { data: { key: string; value: string } }) {
        settings.set(data.key, data.value);
        return data;
      },
    },
    therapy: {
      async findMany() {
        return options.therapies;
      },
    },
    therapyGoal: {
      async createMany({ data }: { data: { therapyId: string; titleKey: string }[] }) {
        let count = 0;
        for (const row of data) {
          if (!goals.some((existing) => existing.therapyId === row.therapyId && existing.titleKey === row.titleKey)) {
            goals.push({ therapyId: row.therapyId, titleKey: row.titleKey });
            count += 1;
          }
        }
        return { count };
      },
      async delete({ where }: { where: { therapyId: string; titleKey: string } }) {
        const index = goals.findIndex((g) => g.therapyId === where.therapyId && g.titleKey === where.titleKey);
        if (index >= 0) goals.splice(index, 1);
      },
    },
  };
  const db = {
    async $transaction<T>(work: (client: typeof tx) => Promise<T>) {
      return work(tx);
    },
  };
  return { db: db as never, goals, settings };
}

const therapies = [
  { id: "t-pt", key: "physiotherapy" },
  { id: "t-ot", key: "occupational-therapy" },
  { id: "t-bt", key: "behaviour-therapy" },
  { id: "t-st", key: "speech-therapy" },
  { id: "t-adl", key: "adl-training" },
  { id: "t-rt", key: "remedial-teaching" },
];

test("the first run adds the document's goals to the matching therapies and records a marker", async () => {
  const { db, goals, settings } = fakeDb({ therapies });
  const result = await seedGoals(db);
  const expected = GOAL_SEEDS.reduce((sum, seed) => sum + seed.goals.length, 0);
  assert.deepEqual(result, { ran: true, goals: expected });
  assert.equal(goals.length, expected);
  assert.ok(settings.has(GOALS_SEEDED_KEY));
});

test("a second run changes nothing", async () => {
  const { db, goals } = fakeDb({ therapies });
  await seedGoals(db);
  const before = goals.length;
  assert.deepEqual(await seedGoals(db), { ran: false });
  assert.equal(goals.length, before);
});

test("a goal an administrator deleted is not brought back on the next start", async () => {
  const { db, goals } = fakeDb({ therapies });
  await seedGoals(db);
  const removed = goals.find((g) => g.therapyId === "t-pt");
  assert.ok(removed);
  goals.splice(goals.indexOf(removed), 1);
  await seedGoals(db);
  assert.equal(goals.some((g) => g.therapyId === "t-pt" && g.titleKey === removed.titleKey), false);
});

test("a therapy not in the catalogue is skipped rather than failing the whole seed", async () => {
  const { db, goals } = fakeDb({ therapies: [{ id: "t-pt", key: "physiotherapy" }] });
  const result = await seedGoals(db);
  assert.equal(result.ran, true);
  assert.equal(goals.every((g) => g.therapyId === "t-pt"), true);
  assert.equal(goals.length, GOAL_SEEDS[0].goals.length);
});
