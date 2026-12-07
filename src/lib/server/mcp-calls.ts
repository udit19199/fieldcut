import { createHash } from "node:crypto";

import type { JsonObject } from "@/lib/contract";
import type { McpCall, ServerArgs, ServerCall } from "@/lib/mcp-tools";

import { takeDaily } from "./rate-limit";
import { relay } from "./relay";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export interface CallToolResult {
  content: ContentBlock[];
  structuredContent?: JsonObject;
  isError?: boolean;
}

const DAILY_CALLS = 600;

const done = (result: JsonObject): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(result) }],
  structuredContent: result,
});

const failed = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

const connectHelp = (origin: string) =>
  `Open ${origin}/edit, click Connect an agent, and add the server with the command shown there (claude mcp add --transport http fieldcut ${origin}/mcp/<session>). Each editor tab has its own link.`;

const onServer: { [K in keyof ServerArgs]: (args: ServerArgs[K], origin: string) => CallToolResult } = {
  open_editor: (args, origin) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) {
      if (value) {
        params.set(key, value);
      }
    }
    return done({
      url: `${origin}/edit${params.size ? `?${params}` : ""}`,
      next: "Ask the person to open the URL, click Connect an agent, and run the command shown. Then call editor_status.",
    });
  },
};

const isServer = (call: McpCall): call is ServerCall => call.tool in onServer;

const runServer = <K extends keyof ServerArgs>(call: { tool: K; args: ServerArgs[K] }, origin: string) =>
  onServer[call.tool](call.args, origin);

export async function callTool(
  session: string | null,
  origin: string,
  call: McpCall,
  timeoutS: number,
  signal: AbortSignal,
): Promise<CallToolResult> {
  if (isServer(call)) {
    return runServer(call, origin);
  }
  if (!session) {
    return failed(`This Fieldcut MCP URL has no editor link. ${connectHelp(origin)}`);
  }
  if (!relay.connected(session)) {
    if (call.tool === "editor_status") {
      return done({ connected: false, open_url: `${origin}/edit`, message: connectHelp(origin) });
    }
    return failed(`The Fieldcut editor tab for this link is not connected. ${connectHelp(origin)}`);
  }
  const quota = createHash("sha256").update(session).digest("hex");
  if (!takeDaily("mcp", quota, DAILY_CALLS)) {
    return failed(`This link reached its limit of ${DAILY_CALLS} calls today. Try again tomorrow.`);
  }
  const client = relay.client(session) ?? "MCP client";
  const outcome = await relay.call(
    session,
    { ...call, id: crypto.randomUUID(), client },
    timeoutS * 1000,
    signal,
  );
  if (!outcome.ok) {
    return failed(outcome.error);
  }
  const result = done(outcome.result);
  if (outcome.image) {
    result.content.unshift({ type: "image", ...outcome.image });
  }
  return result;
}
