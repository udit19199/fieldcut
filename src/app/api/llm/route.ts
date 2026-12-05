import type { LlmRequest } from "@/lib/contract";
import { errorResponse, fail } from "@/lib/server/http";
import { complete } from "@/lib/server/llm";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json()) as LlmRequest;
  if (!body.userKey && !takeDaily("llm", visitorIp(req), 150)) {
    return fail(429, "Daily limit of 150 requests reached. Paste your own OpenCode Go key to keep going.");
  }
  try {
    return Response.json(await complete(body));
  } catch (error) {
    return errorResponse(error);
  }
}
