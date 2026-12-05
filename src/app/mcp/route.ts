import { handleMcp, methodNotAllowed } from "@/lib/server/mcp-endpoint";

export function POST(req: Request): Promise<Response> {
  return handleMcp(req, null);
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
