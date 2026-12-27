import assert from "node:assert/strict";
import test from "node:test";
import { countChildrenUsingDiagnosis } from "./query.ts";

// A diagnosis that a child carries must count as in use, so the screens refuse to delete it.
test("a diagnosis is in use by the children who carry it", async () => {
  const calls: unknown[] = [];
  const client = {
    childDiagnosis: {
      async count(args: unknown) {
        calls.push(args);
        return 3;
      },
    },
  };
  assert.equal(await countChildrenUsingDiagnosis(client as never, "asd"), 3);
  assert.deepEqual(calls, [{ where: { diagnosisId: "asd" } }]);
});
