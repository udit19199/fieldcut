import { withAgent } from "@/lib/server/agent-auth";
import { handleMcp } from "@/lib/server/mcp-endpoint";

export const maxDuration = 300;

export async function POST(req: Request): Promise<Response> {
  return await withAgent(req, async (agent) => await handleMcp(req, { agent }));
}
