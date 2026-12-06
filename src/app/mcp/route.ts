import { handleMcp } from "@/lib/server/mcp-endpoint";

export function POST(req: Request): Promise<Response> {
  return handleMcp(req, null);
}
