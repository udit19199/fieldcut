import { EDITOR_TOOLS, MCP_TOOLS } from "@/lib/mcp-tools";
import { parseJson } from "./http";
import { callTool } from "./mcp-calls";
import { relay, SESSION_PATTERN } from "./relay";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_BODY = 256_000;

const INSTRUCTIONS = `Fieldcut edits a video in the person's open FilmCraft editor tab; every call shows live in the tab's Chat list.
Loop: editor_status, then sequence_inspect, then edit_* or command_batch, then render_frame to look at the result, then undo if it is wrong.
Clip ids change after a split, so read ids from the latest result. Long work (export_video, cut_hooks, generate_*) returns a job_id: call jobs_wait until all_terminal.`;

type Id = string | number | null;

type RpcRequest = { id?: Id; method: string; params?: Record<string, unknown> };

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

const rpcError = (id: Id, code: number, message: string, status = 200) =>
  Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });

type Schema = {
  type?: string;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: Schema;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
};

function bounds(schema: Schema, value: unknown, path: string): string | null {
  const size =
    typeof value === "number"
      ? value
      : typeof value === "string" || Array.isArray(value)
        ? value.length
        : null;
  if (size === null) return null;
  const low =
    typeof value === "number" ? schema.minimum : Array.isArray(value) ? schema.minItems : schema.minLength;
  const high =
    typeof value === "number" ? schema.maximum : Array.isArray(value) ? schema.maxItems : schema.maxLength;
  const unit = typeof value === "number" ? "" : Array.isArray(value) ? " items" : " characters";
  if (low !== undefined && size < low) return `${path} must be at least ${low}${unit}`;
  if (high !== undefined && size > high) return `${path} must be at most ${high}${unit}`;
  return null;
}

function typeOk(type: string | undefined, value: unknown): boolean {
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "integer") return Number.isInteger(value);
  if (type === "array") return Array.isArray(value);
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  return type === undefined || typeof value === type;
}

function check(schema: Schema, value: unknown, path: string): string | null {
  if (!typeOk(schema.type, value))
    return `${path} must be ${schema.type === "integer" ? "an" : "a"} ${schema.type}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path} must be one of ${schema.enum.join(", ")}`;
  const outside = bounds(schema, value, path);
  if (outside) return outside;
  if (Array.isArray(value) && schema.items) {
    for (const [index, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${index}]`);
      if (problem) return problem;
    }
  }
  if (schema.type !== "object" || !schema.properties) return null;
  const record = value as Record<string, unknown>;
  const accepted = Object.keys(schema.properties);
  const unknown = Object.keys(record).find((key) => !accepted.includes(key));
  if (unknown && schema.additionalProperties === false) {
    return `unknown argument ${path}.${unknown}; accepted: ${accepted.join(", ") || "none"}`;
  }
  const missing = schema.required?.find((key) => record[key] === undefined);
  if (missing) return `missing required argument ${path}.${missing}`;
  for (const [key, child] of Object.entries(schema.properties)) {
    if (record[key] === undefined) continue;
    const problem = check(child, record[key], `${path}.${key}`);
    if (problem) return problem;
  }
  return null;
}

function checkArgs(name: string, schema: Schema, args: Record<string, unknown>): string | null {
  const problem = check(schema, args, "arguments");
  if (problem || name !== "command_batch") return problem;
  for (const [index, step] of (args.steps as { tool: string; args: Record<string, unknown> }[]).entries()) {
    const spec = EDITOR_TOOLS.find((entry) => entry.name === step.tool);
    const inner = spec && check(spec.parameters as Schema, step.args, `steps[${index}].args`);
    if (inner) return inner;
  }
  return null;
}

async function dispatch(request: RpcRequest, session: string | null, origin: string): Promise<unknown> {
  const params = request.params ?? {};
  switch (request.method) {
    case "initialize": {
      const asked = String(params.protocolVersion);
      const clientInfo = params.clientInfo as { name?: string } | undefined;
      if (session && clientInfo?.name) relay.hello(session, clientInfo.name.slice(0, 40));
      return {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "fieldcut", title: "Fieldcut", version: "0.1.0" },
        instructions: INSTRUCTIONS,
      };
    }
    case "ping":
      return {};
    case "tools/list":
      return { tools: MCP_TOOLS.map(({ where, timeoutS, ...tool }) => tool) };
    case "tools/call": {
      const tool = MCP_TOOLS.find((entry) => entry.name === params.name);
      if (!tool) {
        throw new RpcError(
          -32602,
          `Unknown tool ${String(params.name)}. Tools: ${MCP_TOOLS.map((entry) => entry.name).join(", ")}`,
        );
      }
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const problem = checkArgs(tool.name, tool.inputSchema as Schema, args);
      if (problem) throw new RpcError(-32602, `${tool.name}: ${problem}`);
      return callTool(session, origin, tool, args);
    }
    default:
      throw new RpcError(-32601, `Method not found: ${request.method}`);
  }
}

export async function handleMcp(req: Request, session: string | null): Promise<Response> {
  const origin = new URL(req.url).origin;
  const from = req.headers.get("origin");
  if (from && from !== origin) return rpcError(null, -32600, "Origin not allowed", 403);
  if (session !== null && !SESSION_PATTERN.test(session)) {
    return rpcError(null, -32600, "This is not a Fieldcut editor link.", 404);
  }
  const text = await req.text();
  if (text.length > MAX_BODY) return rpcError(null, -32600, "Request too large", 413);
  const request = parseJson<RpcRequest | RpcRequest[]>(text);
  if (request === undefined) return rpcError(null, -32700, "Parse error: the body is not JSON");
  if (Array.isArray(request)) return rpcError(null, -32600, "Batches are not supported; send one request");
  if (request.id === undefined) return new Response(null, { status: 202 });
  const id = request.id;
  try {
    return Response.json({ jsonrpc: "2.0", id, result: await dispatch(request, session, origin) });
  } catch (error) {
    return rpcError(id, error instanceof RpcError ? error.code : -32603, (error as Error).message);
  }
}
