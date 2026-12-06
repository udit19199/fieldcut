import type {
  HookRequest,
  HookResponse,
  HookTool,
  JsonObject,
  JsonSchema,
  ObjectSchema,
} from "@/lib/contract";
import { checked } from "@/lib/filmcraft/args";
import { fetchJson, HttpError, parseJson } from "./http";
import { complete } from "./llm";

type HookResult = HookResponse["result"];

type TextContent = { type: "text"; text: string };

type CallToolResult = { content: TextContent[]; structuredContent?: HookResult; isError?: boolean };

type ToolsCallReply =
  | { jsonrpc: "2.0"; id: number; result: CallToolResult }
  | { jsonrpc: "2.0"; id: number; error: { code: number; message: string } };

const text: JsonSchema = { type: "string" };
const count: JsonSchema = { type: "integer" };
const winner: JsonSchema = { type: "string", enum: ["A", "B", "tie"] };

const object = (properties: Record<string, JsonSchema>): ObjectSchema => ({
  type: "object",
  properties,
  required: Object.keys(properties),
});

const RESULT_SCHEMAS: Record<HookTool, ObjectSchema> = {
  write_hooks: object({
    status: { type: "string", enum: ["drafted"] },
    creative_direction: text,
    hooks: {
      type: "array",
      minItems: 1,
      items: object({ picture: text, on_screen_text: text, speech: text, sound: text }),
    },
  }),
  rank_hooks: object({
    leaderboard: {
      type: "array",
      items: object({ index: count, wins: count, ties: count, losses: count, inconclusive: count }),
    },
    comparisons: { type: "array", items: object({ a: count, b: count, winner, reasoning: text }) },
  }),
  compare_hooks: object({ winner, reasoning: text }),
};

export const isHookTool = (tool: string): tool is HookTool => Object.hasOwn(RESULT_SCHEMAS, tool);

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
  const { content, structuredContent, isError } = reply.result;
  const message = content.map((block) => block.text).join("");
  if (isError) throw new Error(message);
  return structuredContent ?? JSON.parse(message);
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
  const reply = message.content ?? "";
  const json = parseJson<JsonObject>(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
  if (json === undefined) throw new HttpError(502, "The open model did not reply with a JSON object.");
  const result = checked<HookResult>(RESULT_SCHEMAS[req.tool], json);
  if (!result.ok) throw new HttpError(502, `The open model replied in the wrong shape: ${result.error}`);
  return result.args;
}

export async function runHook(req: HookRequest): Promise<HookResponse> {
  const remote = await viaAttentionGrab(req)
    .then((result) => (conclusive(result) ? result : null))
    .catch(() => null);
  if (remote) return { ranker: "attentiongrab", result: remote };
  return { ranker: "open-model", result: await viaOpenModel(req) };
}
