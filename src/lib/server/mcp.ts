import { env } from "./env";

type ToolReply<T> = {
  result?: { isError?: boolean; structuredContent?: T; content?: { type: string; text: string }[] };
  error?: { message: string };
};

export async function callTool<T>(name: string, args: object): Promise<T> {
  const res = await fetch(env("HOOKS_MCP_URL") ?? "https://convictionlabs.ai/hook-model/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Hook server answered ${res.status}`);
  const reply = (await res.json()) as ToolReply<T>;
  const text = reply.result?.content?.[0]?.text;
  if (reply.error) throw new Error(reply.error.message);
  if (reply.result?.isError) throw new Error(text ?? "Hook server reported an error");
  if (reply.result?.structuredContent) return reply.result.structuredContent;
  if (!text) throw new Error("Hook server returned no result");
  return JSON.parse(text) as T;
}
