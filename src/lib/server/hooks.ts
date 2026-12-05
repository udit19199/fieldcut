import type { HookRequest, HookResponse } from "@/lib/contract";
import { complete } from "./llm";
import { callTool } from "./mcp";

type HookResult = HookResponse["result"];

const SYSTEM =
  "You judge and write the first three seconds of short-form video ads. Reply with one JSON object and no other text.";

const POSITIONS = "Hooks are numbered from 1 in the order given.";

function prompt(req: HookRequest): string {
  if (req.tool === "write_hooks") {
    return [
      `Write ${req.count} different hooks in ${req.language} for this brief:`,
      req.brief,
      'Reply as {"status":"drafted","creative_direction":"one short paragraph","hooks":[{"picture":"","on_screen_text":"","speech":"","sound":""}]}.',
    ].join("\n");
  }
  if (req.tool === "compare_hooks") {
    return [
      `Hook A: ${JSON.stringify(req.hook_a)}`,
      `Hook B: ${JSON.stringify(req.hook_b)}`,
      req.context ? `Context: ${req.context}` : "",
      'Pick the hook that holds a viewer better. Reply as {"winner":"a" or "b" or "tie","reasoning":"two sentences"}.',
    ].join("\n");
  }
  return [
    `Hooks: ${JSON.stringify(req.hooks)}`,
    POSITIONS,
    req.context ? `Context: ${req.context}` : "",
    "Compare every pair once. In wins, ties and losses count each hook's results; inconclusive stays 0. Sort the leaderboard best first.",
    'Reply as {"leaderboard":[{"index":1,"wins":0,"ties":0,"losses":0,"inconclusive":0}],"comparisons":[{"a":1,"b":2,"winner":"a" or "b" or "tie","reasoning":"one sentence"}]}.',
  ].join("\n");
}

function conclusive(result: HookResult): boolean {
  if ("comparisons" in result) return result.comparisons.some((c) => c.winner !== "inconclusive");
  if ("winner" in result) return result.winner !== "inconclusive";
  return true;
}

async function viaOpenModel(req: HookRequest): Promise<HookResult> {
  const { message } = await complete({
    model: "deepseek-v4.1-flash",
    session: "hooks",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt(req) },
    ],
    tools: [],
  });
  const text = message.content ?? "";
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as HookResult;
}

export async function runHook(req: HookRequest): Promise<HookResponse> {
  const { tool, ...args } = req;
  const remote = await callTool<HookResult>(tool, args).catch(() => null);
  if (remote && conclusive(remote)) return { ranker: "attentiongrab", result: remote };
  return { ranker: "open-model", result: await viaOpenModel(req) };
}
