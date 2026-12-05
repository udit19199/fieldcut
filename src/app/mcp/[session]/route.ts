import { handleMcp, methodNotAllowed } from "@/lib/server/mcp-endpoint";

export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/mcp/[session]">): Promise<Response> {
  return handleMcp(req, (await ctx.params).session);
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
