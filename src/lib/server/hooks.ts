import type { HookRequest, HookResponse } from "@/lib/contract";
import { fetchJson, HttpError, parseJson } from "./http";
import { complete } from "./llm";

type HookResult = HookResponse["result"];

type TextContent = { type: "text"; text: string };

type CallToolResult =
  | { content: TextContent[]; structuredContent: HookResult; isError?: false }
  | { content: TextContent[]; isError: true };

type ToolsCallReply =
  | { jsonrpc: "2.0"; id: number; result: CallToolResult }
  | { jsonrpc: "2.0"; id: number; error: { code: number; message: string } };

const SYSTEM =
  "You judge and write the first three seconds of short-form video ads. Reply with one JSON object and no other text.";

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
      'Pick the hook that holds a viewer better. Reply as {"winner":"A" or "B" or "tie","reasoning":"two sentences"}.',
    ].join("\n");
  }
  return [
    `Hooks: ${JSON.stringify(req.hooks)}`,
    "Hooks are numbered from 1 in the order given.",
    req.context ? `Context: ${req.context}` : "",
    "Compare every pair once. In wins, ties and losses count each hook's results; inconclusive stays 0. Sort the leaderboard best first.",
    'Reply as {"leaderboard":[{"index":1,"wins":0,"ties":0,"losses":0,"inconclusive":0}],"comparisons":[{"a":1,"b":2,"winner":"A" or "B" or "tie","reasoning":"one sentence"}]}.',
  ].join("\n");
}

function conclusive(result: HookResult): boolean {
  if ("comparisons" in result) return result.comparisons.some((c) => c.winner !== "inconclusive");
  if ("winner" in result) return result.winner !== "inconclusive";
  return true;
}

async function viaAttentionGrab({ tool, ...args }: HookRequest): Promise<HookResult> {
  const reply = await fetchJson<ToolsCallReply>(
    process.env.HOOKS_MCP_URL ?? "https://convictionlabs.ai/hook-model/mcp",
    {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: tool, arguments: args },
      }),
      signal: AbortSignal.timeout(60000),
    },
  );
  if ("error" in reply) throw new Error(reply.error.message);
  if (reply.result.isError) throw new Error(reply.result.content.map((block) => block.text).join(" "));
  return reply.result.structuredContent;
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
  const result = parseJson<HookResult>(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (result === undefined) throw new HttpError(502, "The open model did not reply with a JSON object.");
  return result;
}

export async function runHook(req: HookRequest): Promise<HookResponse> {
  const remote = await viaAttentionGrab(req).catch(() => null);
  if (remote && conclusive(remote)) return { ranker: "attentiongrab", result: remote };
  return { ranker: "open-model", result: await viaOpenModel(req) };
}
