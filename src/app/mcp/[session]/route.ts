import { handleMcp } from "@/lib/server/mcp-endpoint";

export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/mcp/[session]">): Promise<Response> {
  return await handleMcp(req, { session: (await ctx.params).session });
}
