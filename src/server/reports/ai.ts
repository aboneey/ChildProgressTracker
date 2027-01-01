// Calls Anthropic for a report draft. What is sent and what is accepted is decided in ai-request.ts.

import Anthropic from "@anthropic-ai/sdk";
import type { LockedPlan } from "./data";
import { AI_SCHEMA, AI_SYSTEM, buildAiRequest, readAiAnswer } from "./ai-request";
import type { ReportText } from "./text";

const MODEL = "claude-opus-5-6";
const ATTEMPTS = 2;

export type AiDraft = { error: string; text: null; model: "" } | { error: ""; text: ReportText; model: string };

const failed = (error: string): AiDraft => ({ error, text: null, model: "" });
const TRY_AGAIN = "The AI draft did not come through. Your report is unchanged. Try again in a few minutes.";

// AI writing is available only when the centre has set its own Anthropic key on the server.
export function aiReady(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export async function writeAiDraft(plan: Pick<LockedPlan, "source" | "ai">): Promise<AiDraft> {
  if (!aiReady()) {
    return failed("AI writing is not set up on this server yet.");
  }
  const request = buildAiRequest(plan.source, plan.ai);
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY?.trim(), timeout: 90_000, maxRetries: 1 });
  try {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16_000,
        system: AI_SYSTEM,
        output_config: { effort: "medium", format: { type: "json_schema", schema: AI_SCHEMA } },
        // If a safety check declines the request by mistake, Anthropic reruns it on another of its own models.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        messages: [{ role: "user", content: request.message }],
      });
      let problem: string = response.stop_reason ?? "no stop reason";
      if (response.stop_reason === "end_turn") {
        const answer = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).at(-1) ?? "";
        const read = readAiAnswer(answer, plan.source, request.withheld);
        if (read.text) {
          return { error: "", text: read.text, model: response.model };
        }
        problem = read.problem;
      }
      console.warn(`AI report draft: attempt ${attempt} not used (${problem})`);
      if (response.stop_reason === "refusal") {
        break;
      }
    }
    return failed(TRY_AGAIN);
  } catch (error) {
    // Only the kind of failure is logged, never the request or the answer.
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error(`AI report draft: key refused (${error.status})`);
      return failed("Anthropic did not accept this server's key. Ask your administrator to check it.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      console.error("AI report draft: rate limited");
      return failed("The AI service is busy. Your report is unchanged. Try again in a few minutes.");
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`AI report draft: ${error.name} ${error.status ?? "no answer"}`);
      return failed(TRY_AGAIN);
    }
    throw error;
  }
}
