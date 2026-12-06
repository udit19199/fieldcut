import type { JsonObject } from "@/lib/contract";
import { checkArgs } from "@/lib/filmcraft/args";
import { EDITOR_TOOLS, MCP_TOOLS, type McpCall, type McpTool } from "@/lib/mcp-tools";
import { declaredTooLarge, foreignOrigin, parseJson } from "./http";
import { type CallToolResult, callTool } from "./mcp-calls";
import { relay, SESSION_PATTERN } from "./relay";

const LATEST = "2025-11-25";
const VERSIONS = [LATEST, "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_BODY = 256_000;

const INSTRUCTIONS = `Fieldcut edits a video in the person's open FilmCraft editor tab; every call shows live in the tab's Chat list.
Loop: editor_status, then sequence_inspect, then edit_* or command_batch, then render_frame to look at the result, then undo if it is wrong.
Clip ids change after a split, so read ids from the latest result. Long work (export_video, cut_hooks, generate_*) returns a job_id: call jobs_wait until all_terminal.`;

type Id = string | number | null;

type InitializeParams = {
  protocolVersion: string;
  capabilities: JsonObject;
  clientInfo: { name: string; version: string };
};

type CallToolParams = { name: string; arguments?: JsonObject };

type RpcRequest = { jsonrpc: "2.0"; id?: Id } & (
  | { method: "initialize"; params: InitializeParams }
  | { method: "tools/call"; params: CallToolParams }
  | { method: "ping" | "tools/list" | `notifications/${string}` }
);

type InitializeResult = {
  protocolVersion: string;
  capabilities: { tools: { listChanged: false } };
  serverInfo: { name: string; title: string; version: string };
  instructions: string;
};

type ListToolsResult = { tools: Omit<McpTool, "where" | "timeoutS">[] };

type RpcResult = InitializeResult | ListToolsResult | CallToolResult | Record<string, never>;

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

function parseCall(tool: McpTool, args: JsonObject): McpCall {
  const problem = checkArgs(tool.inputSchema, args);
  if (problem) throw new RpcError(-32602, `${tool.name}: ${problem}`);
  const call = { tool: tool.name, args } as McpCall;
  if (call.tool !== "command_batch") return call;
  for (const [index, step] of call.args.steps.entries()) {
    const spec = EDITOR_TOOLS.find((entry) => entry.name === step.tool);
    const inner = spec && checkArgs(spec.parameters, step.args, `steps[${index}].args`);
    if (inner) throw new RpcError(-32602, `${tool.name}: ${inner}`);
  }
  return call;
}

async function dispatch(request: RpcRequest, session: string | null, origin: string): Promise<RpcResult> {
  switch (request.method) {
    case "initialize": {
      const { protocolVersion, clientInfo } = request.params;
      if (session) relay.hello(session, clientInfo.name.slice(0, 40));
      return {
        protocolVersion: VERSIONS.includes(protocolVersion) ? protocolVersion : LATEST,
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
      const { name, arguments: args = {} } = request.params;
      const tool = MCP_TOOLS.find((entry) => entry.name === name);
      if (!tool) {
        throw new RpcError(
          -32602,
          `Unknown tool ${name}. Tools: ${MCP_TOOLS.map((entry) => entry.name).join(", ")}`,
        );
      }
      return callTool(session, origin, parseCall(tool, args), tool.timeoutS);
    }
    default:
      throw new RpcError(-32601, `Method not found: ${request.method}`);
  }
}

export async function handleMcp(req: Request, session: string | null): Promise<Response> {
  const origin = new URL(req.url).origin;
  if (foreignOrigin(req)) return rpcError(null, -32600, "Origin not allowed", 403);
  if (session !== null && !SESSION_PATTERN.test(session)) {
    return rpcError(null, -32600, "This is not a Fieldcut editor link.", 404);
  }
  if (declaredTooLarge(req, MAX_BODY)) return rpcError(null, -32600, "Request too large", 413);
  const text = await req.text();
  if (text.length > MAX_BODY) return rpcError(null, -32600, "Request too large", 413);
  const request = parseJson<RpcRequest | RpcRequest[] | string | number | boolean | null>(text);
  if (request === undefined) return rpcError(null, -32700, "Parse error: the body is not JSON");
  if (Array.isArray(request)) return rpcError(null, -32600, "Batches are not supported; send one request");
  if (typeof request !== "object" || request === null) {
    return rpcError(null, -32600, "Invalid Request: the body must be a JSON-RPC request object");
  }
  const { id } = request;
  if (id === undefined) return new Response(null, { status: 202 });
  return dispatch(request, session, origin).then(
    (result) => Response.json({ jsonrpc: "2.0", id, result }),
    (error: Error) => rpcError(id, error instanceof RpcError ? error.code : -32603, error.message),
  );
}
