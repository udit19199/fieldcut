import type { HookRequest } from "@/lib/contract";
import { runHook } from "@/lib/server/hooks";
import { errorResponse, fail } from "@/lib/server/http";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

export const maxDuration = 120;

function valid(body: HookRequest): boolean {
  const short = (value: unknown, max: number) =>
    value === undefined || (typeof value === "string" && value.length <= max);
  if (body.tool === "write_hooks") {
    return typeof body.brief === "string" && body.brief.length <= 8000 && [1, 2, 3].includes(body.count);
  }
  if (body.tool === "rank_hooks") {
    return (
      Array.isArray(body.hooks) &&
      body.hooks.length >= 2 &&
      body.hooks.length <= 4 &&
      short(body.context, 2000)
    );
  }
  return body.tool === "compare_hooks" && Boolean(body.hook_a && body.hook_b) && short(body.context, 2000);
}

export async function POST(req: Request): Promise<Response> {
  const text = await req.text();
  if (text.length > 40_000) return fail(413, "Request too large.");
  try {
    const body = JSON.parse(text) as HookRequest;
    if (!valid(body))
      return fail(400, "Bad hook request: rank_hooks needs 2 to 4 hooks, write_hooks a brief.");
    if (!takeDaily("hooks", visitorIp(req), 20)) {
      return fail(429, "Daily limit of 20 hook requests reached. Try again tomorrow.");
    }
    return Response.json(await runHook(body));
  } catch (error) {
    return errorResponse(error);
  }
}
