import assert from "node:assert/strict";
import test from "node:test";
import { BRANCHES, DIAGNOSES, THERAPIES } from "./catalogue-data.ts";
import { CATALOGUES_SEEDED_KEY, seedCatalogues } from "./seed-catalogues.ts";

// A small in-memory stand-in for the parts of Prisma the seed uses. It also enforces
// the same uniqueness rules as the database, so a seed that would violate them fails here.
type Row = Record<string, unknown> & { key: string | null; name: string; isOther?: boolean };

function table(label: string, options: { oneOther: boolean }) {
  const rows: Row[] = [];
  return {
    rows,
    async findMany() {
      return rows.map((row) => ({ ...row }));
    },
    async createMany({ data }: { data: Row[] }) {
      for (const item of data) {
        if (item.key !== null && rows.some((row) => row.key === item.key)) {
          throw new Error(`${label}: duplicate key ${item.key}`);
        }
        if (rows.some((row) => row.name.toLowerCase() === item.name.toLowerCase())) {
          throw new Error(`${label}: duplicate name ${item.name}`);
        }
        if (options.oneOther && item.isOther && rows.some((row) => row.isOther)) {
          throw new Error(`${label}: second Others row`);
        }
        rows.push({ ...item });
      }
      return { count: data.length };
    },
  };
}

function fakeDb(options: { failAfterCatalogues?: boolean } = {}) {
  const branch = table("branch", { oneOther: false });
  const diagnosis = table("diagnosis", { oneOther: true });
  const therapy = table("therapy", { oneOther: true });
  const settings = new Map<string, string>();

  const tx = {
    branch,
    diagnosis,
    therapy,
    systemSetting: {
      async findUnique({ where }: { where: { key: string } }) {
        return settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null;
      },
      async create({ data }: { data: { key: string; value: string } }) {
        if (options.failAfterCatalogues) {
          throw new Error("simulated crash before the marker is written");
        }
        settings.set(data.key, data.value);
        return data;
      },
    },
  };

  // Mirrors a real transaction: if the callback throws, nothing it wrote is kept.
  const db = {
    async $transaction<T>(callback: (client: typeof tx) => Promise<T>): Promise<T> {
      const snapshot = {
        branch: branch.rows.map((row) => ({ ...row })),
        diagnosis: diagnosis.rows.map((row) => ({ ...row })),
        therapy: therapy.rows.map((row) => ({ ...row })),
        settings: new Map(settings),
      };
      try {
        return await callback(tx);
      } catch (error) {
        branch.rows.splice(0, branch.rows.length, ...snapshot.branch);
        diagnosis.rows.splice(0, diagnosis.rows.length, ...snapshot.diagnosis);
        therapy.rows.splice(0, therapy.rows.length, ...snapshot.therapy);
        settings.clear();
        for (const [key, value] of snapshot.settings) {
          settings.set(key, value);
        }
        throw error;
      }
    },
  };

  return { db: db as never, branch, diagnosis, therapy, settings };
}

test("the first run creates every catalogue entry from the proforma and records a marker", async () => {
  const { db, branch, diagnosis, therapy, settings } = fakeDb();
  const result = await seedCatalogues(db);

  assert.deepEqual(result, {
    ran: true,
    branches: BRANCHES.length,
    diagnoses: DIAGNOSES.length,
    therapies: THERAPIES.length,
  });
  assert.equal(branch.rows.length, 2);
  assert.equal(diagnosis.rows.length, 16);
  assert.equal(therapy.rows.length, 10);
  assert.ok(settings.has(CATALOGUES_SEEDED_KEY));
});

test("sort order leaves room between entries so an administrator can insert and reorder", async () => {
  const { db, diagnosis } = fakeDb();
  await seedCatalogues(db);
  const orders = diagnosis.rows.map((row) => row.sortOrder as number);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
  assert.equal(orders[0], 10);
  assert.equal(orders[1] - orders[0], 10);
});

test("a second run changes nothing", async () => {
  const { db, diagnosis } = fakeDb();
  await seedCatalogues(db);
  const before = JSON.stringify(diagnosis.rows);
  const result = await seedCatalogues(db);
  assert.deepEqual(result, { ran: false });
  assert.equal(JSON.stringify(diagnosis.rows), before);
});

test("an entry an administrator deleted is not brought back on the next start", async () => {
  const { db, diagnosis } = fakeDb();
  await seedCatalogues(db);
  const index = diagnosis.rows.findIndex((row) => row.key === "gdd");
  diagnosis.rows.splice(index, 1);

  await seedCatalogues(db);
  assert.equal(
    diagnosis.rows.some((row) => row.key === "gdd"),
    false,
  );
});

test("an entry an administrator renamed or deactivated keeps those changes", async () => {
  const { db, diagnosis, therapy } = fakeDb();
  await seedCatalogues(db);
  const asd = diagnosis.rows.find((row) => row.key === "asd");
  assert.ok(asd);
  asd.name = "Autism Spectrum Disorder";
  const speech = therapy.rows.find((row) => row.key === "speech-therapy");
  assert.ok(speech);
  speech.active = false;

  await seedCatalogues(db);
  assert.equal(diagnosis.rows.filter((row) => row.key === "asd").length, 1);
  assert.equal(asd.name, "Autism Spectrum Disorder");
  assert.equal(speech.active, false);
});

test("a first run that stopped part-way is completed without duplicating what was written", async () => {
  const { db, branch, diagnosis, therapy, settings } = fakeDb();
  // State left by a crash: branches and some diagnoses exist, the marker does not.
  await branch.createMany({ data: [{ key: "attapur", name: "Attapur" }] });
  await diagnosis.createMany({ data: [{ key: "gdd", name: "GDD", isOther: false }] });

  const result = await seedCatalogues(db);
  assert.deepEqual(result, {
    ran: true,
    branches: 1,
    diagnoses: DIAGNOSES.length - 1,
    therapies: THERAPIES.length,
  });
  assert.equal(branch.rows.length, 2);
  assert.equal(diagnosis.rows.length, DIAGNOSES.length);
  assert.equal(therapy.rows.length, THERAPIES.length);
  assert.ok(settings.has(CATALOGUES_SEEDED_KEY));
});

test("an entry an administrator already typed in by hand is adopted, not duplicated", async () => {
  const { db, therapy } = fakeDb();
  // Same name, different capitalisation, no key: the database would reject a duplicate.
  await therapy.createMany({
    data: [{ key: null, name: "physiotherapy", kind: "THERAPY", takesGoals: true, isOther: false }],
  });

  await seedCatalogues(db);
  assert.equal(therapy.rows.filter((row) => row.name.toLowerCase() === "physiotherapy").length, 1);
  assert.equal(therapy.rows.length, THERAPIES.length);
});

test("an existing Others row under another name stops a second one being created", async () => {
  const { db, diagnosis } = fakeDb();
  await diagnosis.createMany({
    data: [{ key: "other", name: "Other (please state)", isOther: true }],
  });

  await seedCatalogues(db);
  assert.equal(diagnosis.rows.filter((row) => row.isOther).length, 1);
});

test("a failure before the marker is written leaves nothing behind, so the next start retries cleanly", async () => {
  const { db, branch, diagnosis, therapy, settings } = fakeDb({ failAfterCatalogues: true });
  await assert.rejects(() => seedCatalogues(db), /simulated crash/);

  assert.equal(branch.rows.length, 0);
  assert.equal(diagnosis.rows.length, 0);
  assert.equal(therapy.rows.length, 0);
  assert.equal(settings.size, 0);
});
