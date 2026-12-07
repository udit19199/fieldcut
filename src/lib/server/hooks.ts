import type {
  HookRankResult,
  HookRequest,
  HookResponse,
  HookTool,
  HookWriteResult,
  JsonObject,
  JsonSchema,
  JsonValue,
  ObjectSchema,
  OpeningRankResult,
  VariationOpening,
} from "@/lib/contract";
import { checked, isObject } from "@/lib/filmcraft/args";

import { fetchJson, HttpError, parseJson } from "./http";
import { complete } from "./llm";

type HookResult = HookResponse["result"];

type UpstreamRequest = Extract<HookRequest, { tool: "write_hooks" | "rank_hooks" }>;

interface TextContent {
  type: "text";
  text: string;
}

interface CallToolResult {
  content: TextContent[];
  structuredContent?: HookResult;
  isError?: boolean;
}

type ToolsCallReply =
  | { jsonrpc: "2.0"; id: number; result: CallToolResult }
  | { jsonrpc: "2.0"; id: number; error: { code: number; message: string } };

const text: JsonSchema = { type: "string" };
const count: JsonSchema = { type: "integer" };
const winner: JsonSchema = { type: "string", enum: ["A", "B", "tie", "inconclusive"] };

const object = (properties: Record<string, JsonSchema>): ObjectSchema => ({
  type: "object",
  properties,
  required: Object.keys(properties),
});

const RANK_SCHEMA: ObjectSchema = object({
  leaderboard: {
    type: "array",
    items: object({ index: count, wins: count, ties: count, losses: count, inconclusive: count }),
  },
  comparisons: { type: "array", items: object({ a: count, b: count, winner, reasoning: text }) },
});

const WRITE_SCHEMA: ObjectSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["drafted", "needs_context"] },
    creative_direction: text,
    hooks: {
      type: "array",
      minItems: 1,
      items: object({ picture: text, on_screen_text: text, speech: text, sound: text }),
    },
    questions: { type: "array", minItems: 1, items: text },
  },
  required: ["status"],
  additionalProperties: false,
};

const RESULT_SCHEMAS: Record<HookTool, ObjectSchema> = {
  write_hooks: WRITE_SCHEMA,
  rank_hooks: RANK_SCHEMA,
  rank_openings: RANK_SCHEMA,
};

const SYSTEM =
  "You judge and write the first three seconds of short-form video ads. Reply with one JSON object and no other text.";

function prompt(req: UpstreamRequest): string {
  if (req.tool === "write_hooks") {
    return [
      `Write ${req.count} different hooks in ${req.language} for this brief:`,
      req.brief,
      'Reply as {"status":"drafted","creative_direction":"one short paragraph","hooks":[{"picture":"","on_screen_text":"","speech":"","sound":""}]}.',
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
  return !("comparisons" in result) || result.comparisons.some((c) => c.winner !== "inconclusive");
}

async function viaAttentionGrab({ tool, ...args }: UpstreamRequest): Promise<HookResult> {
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
      signal: AbortSignal.timeout(60_000),
    },
  );
  if ("error" in reply) {
    throw new Error(reply.error.message);
  }
  const { content, structuredContent, isError } = reply.result;
  const message = content.map((block) => block.text).join("");
  if (isError) {
    throw new Error(message);
  }
  const raw = structuredContent ?? parseJson<JsonObject>(message);
  if (!isObject(raw as JsonValue)) {
    throw new Error("AttentionGrab returned no result.");
  }
  const result = checked<HookResult>(RESULT_SCHEMAS[tool], raw as JsonObject);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return tool === "write_hooks" ? checkWrite(result.args) : result.args;
}

async function viaOpenModel(req: UpstreamRequest): Promise<HookResult> {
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
  if (json === undefined) {
    throw new HttpError(502, "The open model did not reply with a JSON object.");
  }
  const result = checked<HookResult>(RESULT_SCHEMAS[req.tool], json);
  if (!result.ok) {
    throw new HttpError(502, `The open model replied in the wrong shape: ${result.error}`);
  }
  return req.tool === "write_hooks" ? checkWrite(result.args) : result.args;
}

function checkWrite(result: HookResult): HookResult {
  if (!("status" in result)) {
    throw new Error("The hook writer returned no status.");
  }
  if (result.status === "needs_context") {
    if (!Array.isArray(result.questions) || result.questions.length === 0) {
      throw new Error("The hook writer asked for context without questions.");
    }
    return result as HookWriteResult;
  }
  if (
    typeof result.creative_direction !== "string" ||
    !Array.isArray(result.hooks) ||
    result.hooks.length === 0
  ) {
    throw new Error("The hook writer returned no direction or hooks.");
  }
  return result as HookWriteResult;
}

function withIds(result: HookRankResult, openings: VariationOpening[]): OpeningRankResult {
  const idOf = (index: number): string => {
    const opening = openings[index - 1];
    if (!opening) {
      throw new HttpError(502, `The ranker numbered opening ${index}, which was not sent.`);
    }
    return opening.id;
  };
  return {
    leaderboard: result.leaderboard.map(({ index, ...rest }) => ({ id: idOf(index), ...rest })),
    comparisons: result.comparisons.map(({ a, b, ...rest }) => ({ a: idOf(a), b: idOf(b), ...rest })),
  };
}

async function ranked(req: UpstreamRequest): Promise<HookResponse> {
  const remote = await viaAttentionGrab(req)
    .then((result) => (conclusive(result) ? result : null))
    .catch(() => null);
  if (remote) {
    return { ranker: "attentiongrab", result: remote };
  }
  return { ranker: "open-model", result: await viaOpenModel(req) };
}

export async function runHook(req: HookRequest): Promise<HookResponse> {
  if (req.tool !== "rank_openings") {
    return await ranked(req);
  }
  const inner: UpstreamRequest = {
    tool: "rank_hooks",
    hooks: req.openings.map((opening) => opening.hook),
    context: req.context,
  };
  const reply = await ranked(inner);
  return { ranker: reply.ranker, result: withIds(reply.result as HookRankResult, req.openings) };
}
