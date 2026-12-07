import { handleMcp } from "@/lib/server/mcp-endpoint";

export async function POST(req: Request): Promise<Response> {
  return await handleMcp(req, null);
}
