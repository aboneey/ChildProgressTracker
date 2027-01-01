import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, test } from "node:test";
import { DEFAULT_PROGRESS_THRESHOLDS } from "../plans/progress.ts";
import { buildAiRequest, readAiAnswer, type AiContext } from "./ai-request.ts";
import { aiReady, writeAiDraft } from "./ai.ts";
import { buildSource } from "./source.ts";

const goal = (title: string, percent: number | null, baseline = 0) => ({ title, percent, baseline });
const source = buildSource(
  {
    month: "2026-12-01",
    childName: "Zorawar Quillfeather",
    admissionNo: "ECDC-2026-077",
    age: "4 years, 2 months",
    branch: "Attapur",
    specialist: "Priyadarshini Specialist",
    services: [
      {
        therapyId: "therapy-id-1",
        name: "Speech therapy",
        goals: [goal("Two words", 100), goal("Tell Uncle Bartholomew about school", 60, 20), goal("Responds to Zorawar", 40)],
      },
      { therapyId: "therapy-id-2", name: "Occupational therapy", goals: [goal("Grasp", null)] },
    ],
  },
  DEFAULT_PROGRESS_THRESHOLDS,
);
const ai: AiContext = {
  typed: new Map([["therapy-id-1", [false, true, false]], ["therapy-id-2", [false]]]),
  next: new Map([["therapy-id-1", [{ title: "Tell Uncle Bartholomew about school", typed: true }, { title: "Three words", typed: false }]]]),
  identifiers: ["Zorawar Quillfeather", "Marmaduke Quillfeather", "Ermintrude", "ECDC-2026-077"],
};
const answer = {
  highlights: "[CHILD] had a good month and can now use two words together.",
  services: [
    { ref: "S1", summary: "[CHILD] achieved two words. They are getting there with [G1].", nextFocus: "We will keep working on [G1]." },
    { ref: "S2", summary: "", nextFocus: "" },
  ],
  homeActivities: ["Name toys together for 5 minutes.", "Look at a picture book 📖 with [CHILD]."],
};

test("the message holds results and catalogue goals, and nothing that identifies the child", () => {
  const { message, withheld } = buildAiRequest(source, ai);
  assert.deepEqual(JSON.parse(message), {
    services: [
      {
        ref: "S1",
        service: "Speech therapy",
        goals: [
          { goal: "Two words", result: "Achieved", started: 0, reached: 100 },
          { goal: "[G1]", result: "In Progress", started: 20, reached: 60 },
          { goal: "[G2]", result: "With Support", started: 0, reached: 40 },
        ],
        nextMonth: ["[G1]", "Three words"],
      },
      { ref: "S2", service: "Occupational therapy", goals: [{ goal: "Grasp", result: "Not reported" }], nextMonth: [] },
    ],
  });
  assert.deepEqual([...withheld], [["[G1]", "Tell Uncle Bartholomew about school"], ["[G2]", "Responds to Zorawar"]]);
});

test("a goal whose origin is not known is withheld", () => {
  const { message } = buildAiRequest(source, { typed: new Map(), next: new Map(), identifiers: [] });
  assert.doesNotMatch(message, /Two words|Grasp|Bartholomew/);
});

test("an answer gets its names back, and becomes wording the report accepts", () => {
  const read = readAiAnswer(JSON.stringify(answer), source, buildAiRequest(source, ai).withheld);
  assert.equal(read.problem, "");
  assert.equal(read.text?.highlights, "Zorawar Quillfeather had a good month and can now use two words together.");
  assert.equal(read.text?.services[0].nextFocus, "We will keep working on “Tell Uncle Bartholomew about school”.");
  assert.equal(read.text?.services[0].therapyId, "therapy-id-1");
  assert.equal(read.text?.homeActivities, "1. Name toys together for 5 minutes.\n2. Look at a picture book with Zorawar Quillfeather.");
});

test("an answer that cannot be trusted is not used", () => {
  const { withheld } = buildAiRequest(source, ai);
  const problem = (change: object) => readAiAnswer(JSON.stringify({ ...answer, ...change }), source, withheld).problem;
  assert.equal(readAiAnswer("{", source, withheld).problem, "not JSON");
  assert.equal(problem({ highlights: 1 }), "wrong shape");
  assert.equal(problem({ services: answer.services.slice(1) }), "services do not match");
  assert.equal(problem({ services: [answer.services[0], answer.services[0]] }), "services do not match");
  assert.equal(problem({ highlights: "[CHILD] reached 60 % this month." }), "states a percent");
  assert.equal(problem({ highlights: "[CHILD] reached 60 percent." }), "states a percent");
  assert.equal(problem({ highlights: "[NAME] did well." }), "unknown placeholder");
  assert.equal(problem({ highlights: "[G9] went well." }), "unknown placeholder");
  assert.match(problem({ highlights: "x".repeat(3000) }), /does not fit/);
});

// A stand-in for Anthropic, so the test sees exactly what leaves the app.
type Reply = { status?: number; body: object };
const saved = { key: process.env.ANTHROPIC_API_KEY, url: process.env.ANTHROPIC_BASE_URL };
afterEach(() => {
  for (const [name, value] of [["ANTHROPIC_API_KEY", saved.key], ["ANTHROPIC_BASE_URL", saved.url]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});
async function withService(replies: Reply[]) {
  const seen: { url: string; headers: string; body: string }[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      seen.push({ url: request.url ?? "", headers: JSON.stringify(request.headers), body });
      const reply = replies[Math.min(seen.length, replies.length) - 1];
      response.writeHead(reply.status ?? 200, { "content-type": "application/json", "x-should-retry": "false" });
      response.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    return { result: await writeAiDraft({ source, ai }), seen };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
const message = (text: string, stop = "end_turn") => ({
  body: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text }] },
});

test("nothing that identifies the child is anywhere in the request that leaves the app", async () => {
  const { result, seen } = await withService([message(JSON.stringify(answer))]);
  assert.equal(result.error, "");
  assert.equal(result.model, "claude-opus-5-6");
  assert.equal(seen.length, 1);
  const whole = seen[0].url + seen[0].headers + seen[0].body;
  for (const secret of ["Zorawar", "Quillfeather", "Marmaduke", "Ermintrude", "Bartholomew", "077", "Attapur", "Priyadarshini", "4 years", "December", "2026-12", "therapy-id"]) {
    assert.ok(!whole.toLowerCase().includes(secret.toLowerCase()), secret);
  }
  const body = JSON.parse(seen[0].body);
  assert.equal(body.model, "claude-opus-5-6");
  assert.equal(body.messages.length, 1);
});

test("an unusable answer is asked for once more, then given up", async () => {
  const fixed = await withService([message("{", "schema_enforcement_failed"), message(JSON.stringify(answer))]);
  assert.equal(fixed.result.error, "");
  const never = await withService([message("{}")]);
  assert.equal(never.seen.length, 2);
  assert.match(never.result.error, /Your report is unchanged/);
  const refused = await withService([message("", "refusal")]);
  assert.equal(refused.seen.length, 1);
  assert.match(refused.result.error, /Your report is unchanged/);
});

test("a refused key, a busy service and a failed service each say what to do", async () => {
  const error = (status: number) => ({ status, body: { type: "error", error: { type: "x", message: "x" } } });
  assert.match((await withService([error(401)])).result.error, /did not accept this server's key/);
  assert.match((await withService([error(429)])).result.error, /busy/);
  assert.match((await withService([error(500)])).result.error, /did not come through/);
});

test("without a key nothing is sent", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(aiReady(), false);
  assert.match((await writeAiDraft({ source, ai })).error, /not set up/);
});
