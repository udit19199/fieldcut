import type { HookRequest } from "@/lib/contract";
import { runHook } from "@/lib/server/hooks";
import { errorResponse, fail } from "@/lib/server/http";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json()) as HookRequest;
  if (body.tool === "rank_hooks" && (body.hooks.length < 2 || body.hooks.length > 4)) {
    return fail(400, "rank_hooks needs 2 to 4 hooks.");
  }
  if (!takeDaily("hooks", visitorIp(req), 20)) {
    return fail(429, "Daily limit of 20 hook requests reached. Try again tomorrow.");
  }
  try {
    return Response.json(await runHook(body));
  } catch (error) {
    return errorResponse(error);
  }
}
