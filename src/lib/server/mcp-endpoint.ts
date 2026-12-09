import type { JsonObject, JsonValue } from "@/lib/contract";
import { checkArgs, isObject } from "@/lib/filmcraft/args";
import type { McpCall, McpTool } from "@/lib/mcp-tools";
import { ACCOUNT_TOOLS, EDITOR_TOOLS, SESSION_TOOLS, scopeOf } from "@/lib/mcp-tools";

import { foreignOrigin, HttpError, parseJson, publicOrigin, readText } from "./http";
import type { CallToolResult, Target } from "./mcp-calls";
import { callTool } from "./mcp-calls";
import { relay, SESSION_PATTERN } from "./relay";

const LATEST = "2026-07-28";
const LEGACY_LATEST = "2025-11-25";
const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const SUPPORTED = [LATEST, ...LEGACY] as const;
const SUPPORTED_SET = new Set<string>(SUPPORTED);
const MAX_BODY = 256_000;
const NO_STORE = { "cache-control": "no-store" };
const SERVER_INFO = { name: "fieldcut", title: "Fieldcut", version: "0.1.0" };
const SERVER_META = { "io.modelcontextprotocol/serverInfo": SERVER_INFO };

const INSTRUCTIONS = `Fieldcut makes and edits short videos for the signed-in account. Start with account_status: it says whether a fal.ai key is saved and how much of today's spend cap is left. Keys are only ever entered on the Fieldcut site.
create_video turns an idea into a video and returns a project id; every editing tool takes that project.
Loop: sequence_inspect, then edit_* or command_batch, then render_frame to look at the result, then undo if it is wrong.
Clip ids change after a split, so read ids from the latest result. Long work (export_video, cut_hooks) returns a job_id: call jobs_wait until all_terminal.`;

type Id = string | number | null;

interface InitializeParams {
  protocolVersion: string;
  capabilities: JsonObject;
  clientInfo: { name: string; version: string };
  _meta?: JsonObject;
}

interface CallToolParams {
  name: string;
  arguments?: JsonObject;
  _meta?: JsonObject;
}

type RpcRequest = { jsonrpc: "2.0"; id?: Id } & (
  | { method: "initialize"; params: InitializeParams }
  | { method: "tools/call"; params: CallToolParams }
  | { method: "server/discover"; params?: JsonObject }
  | { method: "ping" | "tools/list" | `notifications/${string}`; params?: JsonObject }
);

interface InitializeResult {
  protocolVersion: string;
  capabilities: { tools: { listChanged: false } };
  serverInfo: { name: string; title: string; version: string };
  instructions: string;
  resultType: "complete";
  _meta: typeof SERVER_META;
}

interface DiscoverResult {
  supportedVersions: string[];
  capabilities: { tools: { listChanged: false } };
  instructions: string;
  ttlMs: number;
  cacheScope: "public";
  resultType: "complete";
  _meta: typeof SERVER_META;
}

interface ListToolsResult {
  tools: Omit<McpTool, "where" | "timeoutS">[];
  ttlMs: number;
  cacheScope: "public";
  resultType: "complete";
  _meta: typeof SERVER_META;
}

interface PingResult {
  resultType: "complete";
  _meta: typeof SERVER_META;
}

type RpcResult =
  | InitializeResult
  | DiscoverResult
  | ListToolsResult
  | PingResult
  | (CallToolResult & { resultType: "complete"; _meta: typeof SERVER_META });

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly status = 200,
    readonly data?: JsonObject,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

const complete = <T extends object>(
  result: T,
): T & { resultType: "complete"; _meta: typeof SERVER_META } => ({
  ...result,
  resultType: "complete",
  _meta: SERVER_META,
});

const rpcError = (
  id: Id,
  code: number,
  message: string,
  status = 200,
  data?: JsonObject,
  headers: Record<string, string> = {},
) =>
  Response.json(
    { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } },
    { status, headers: { ...NO_STORE, ...headers } },
  );

const toolsFor = (target: Target) => ("agent" in target ? ACCOUNT_TOOLS : SESSION_TOOLS);

function checkScope(target: Target, tool: McpTool, origin: string): void {
  const scope = scopeOf(tool);
  if ("agent" in target && !target.agent.scopes.has(scope)) {
    throw new RpcError(
      -32_001,
      `This connection lacks the ${scope} permission. Reconnect Fieldcut and allow it.`,
      403,
      undefined,
      {
        "www-authenticate": `Bearer error="insufficient_scope", scope="${scope}", resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,
      },
    );
  }
}

const objectOf = (value: unknown): JsonObject | null =>
  isObject(value as JsonValue) ? (value as JsonObject) : null;

function callProblem(tool: McpTool, args: JsonObject): string | null {
  const problem = checkArgs(tool.inputSchema, args);
  if (problem) {
    return `${tool.name}: ${problem}`;
  }
  if (tool.name !== "command_batch") {
    return null;
  }
  const steps = args.steps as { tool: string; args: JsonObject }[];
  for (const [index, step] of steps.entries()) {
    const spec = EDITOR_TOOLS.find((entry) => entry.name === step.tool);
    const inner = spec && checkArgs(spec.parameters, step.args, `steps[${index}].args`);
    if (inner) {
      return `${tool.name}: ${inner}`;
    }
  }
  return null;
}

function metaVersion(request: RpcRequest): string | null {
  const params = "params" in request ? request.params : undefined;
  const meta = objectOf(params)?._meta;
  const value = objectOf(meta)?.["io.modelcontextprotocol/protocolVersion"];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function requestedVersion(request: RpcRequest, req: Request): string | null {
  return metaVersion(request) ?? req.headers.get("mcp-protocol-version");
}

function checkHeaders(request: RpcRequest, req: Request): void {
  const header = req.headers.get("mcp-protocol-version");
  const body = metaVersion(request);
  if (header !== LATEST && body !== LATEST) {
    return;
  }
  if (!header || !body || header !== body) {
    throw new RpcError(-32020, "HeaderMismatch: MCP-Protocol-Version must match params._meta", 400);
  }
  if (req.headers.get("mcp-method") !== request.method) {
    throw new RpcError(-32020, "HeaderMismatch: Mcp-Method must match the request method", 400);
  }
  if (request.method === "tools/call") {
    const name = objectOf(request.params)?.name;
    if (typeof name !== "string" || req.headers.get("mcp-name") !== name) {
      throw new RpcError(-32020, "HeaderMismatch: Mcp-Name must match params.name", 400);
    }
  }
}

function checkVersion(request: RpcRequest, req: Request): void {
  if (request.method === "initialize") {
    return;
  }
  const requested = requestedVersion(request, req);
  if (requested && !SUPPORTED_SET.has(requested)) {
    throw new RpcError(-32022, "Unsupported protocol version", 400, {
      supported: [...SUPPORTED],
      requested,
    });
  }
}

async function dispatch(
  request: RpcRequest,
  target: Target,
  origin: string,
  req: Request,
): Promise<RpcResult> {
  switch (request.method) {
    case "initialize": {
      const params = objectOf(request.params);
      if (
        !params ||
        typeof params.protocolVersion !== "string" ||
        typeof params.clientInfo !== "object" ||
        params.clientInfo === null ||
        typeof (params.clientInfo as JsonObject).name !== "string" ||
        typeof (params.clientInfo as JsonObject).version !== "string"
      ) {
        throw new RpcError(
          -32602,
          "initialize params need protocolVersion, clientInfo.name and clientInfo.version.",
        );
      }
      const info = params.clientInfo as JsonObject;
      if ("session" in target) {
        relay.hello(target.session, String(info.name).slice(0, 40));
      }
      return complete({
        protocolVersion: (LEGACY as readonly string[]).includes(params.protocolVersion)
          ? params.protocolVersion
          : LEGACY_LATEST,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "server/discover": {
      return complete({
        supportedVersions: [...SUPPORTED],
        capabilities: { tools: { listChanged: false } },
        instructions: INSTRUCTIONS,
        ttlMs: 3_600_000,
        cacheScope: "public",
      });
    }
    case "ping": {
      return complete({});
    }
    case "tools/list": {
      return complete({
        tools: toolsFor(target).map(({ where, timeoutS, ...tool }) => tool),
        ttlMs: 60_000,
        cacheScope: "public",
      });
    }
    case "tools/call": {
      const params = objectOf(request.params);
      if (
        !params ||
        typeof params.name !== "string" ||
        (params.arguments !== undefined && objectOf(params.arguments) === null)
      ) {
        throw new RpcError(-32602, "tools/call params need a tool name and an arguments object.");
      }
      const name = params.name;
      const args = objectOf(params.arguments) ?? {};
      const tools = toolsFor(target);
      const tool = tools.find((entry) => entry.name === name);
      if (!tool) {
        throw new RpcError(
          -32_602,
          `Unknown tool ${name}. Tools: ${tools.map((entry) => entry.name).join(", ")}`,
        );
      }
      checkScope(target, tool, origin);
      const problem = callProblem(tool, args);
      if (problem) {
        return complete({ content: [{ type: "text", text: problem }], isError: true });
      }
      return complete(
        await callTool(target, origin, { tool: tool.name, args } as McpCall, tool.timeoutS, req),
      );
    }
    default: {
      throw new RpcError(-32_601, `Method not found: ${request.method}`, 404);
    }
  }
}

export async function handleMcp(req: Request, target: Target): Promise<Response> {
  const origin = publicOrigin(req);
  if (foreignOrigin(req)) {
    return rpcError(null, -32_600, "Origin not allowed", 403);
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return rpcError(null, -32_600, "Send the request as application/json", 415);
  }
  if ("session" in target && !SESSION_PATTERN.test(target.session)) {
    return rpcError(null, -32_600, "This is not a Fieldcut editor link.", 404);
  }
  let text: string;
  try {
    text = await readText(req, MAX_BODY);
  } catch (error) {
    if (error instanceof HttpError) {
      return rpcError(null, -32_600, error.message, error.status);
    }
    throw error;
  }
  const request = parseJson<RpcRequest | RpcRequest[] | string | number | boolean | null>(text);
  if (request === undefined) {
    return rpcError(null, -32_700, "Parse error: the body is not JSON");
  }
  if (Array.isArray(request)) {
    return rpcError(null, -32_600, "Batches are not supported; send one request");
  }
  const rpc = objectOf(request);
  if (!rpc) {
    return rpcError(null, -32_600, "Invalid Request: the body must be a JSON-RPC request object");
  }
  if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
    return rpcError(null, -32_600, "Invalid Request: jsonrpc must be 2.0 and method a string");
  }
  const rawId = rpc.id;
  if (rawId !== undefined && rawId !== null && typeof rawId !== "string" && typeof rawId !== "number") {
    return rpcError(null, -32_600, "Invalid Request: id must be a string, number or null");
  }
  const id = rawId as Id;
  const typed = request as RpcRequest;
  if (id === undefined) {
    try {
      checkHeaders(typed, req);
      checkVersion(typed, req);
    } catch (error) {
      if (error instanceof RpcError) {
        return rpcError(null, error.code, error.message, error.status, error.data);
      }
      throw error;
    }
    return new Response(null, { status: 202, headers: NO_STORE });
  }
  return await (async () => {
    checkHeaders(typed, req);
    checkVersion(typed, req);
    return await dispatch(typed, target, origin, req);
  })()
    .then((result) => Response.json({ jsonrpc: "2.0", id, result }, { headers: NO_STORE }))
    .catch((error: Error) => {
      if (error instanceof RpcError) {
        return rpcError(id, error.code, error.message, error.status, error.data, error.headers);
      }
      return rpcError(id, -32_603, "Internal error");
    });
}
