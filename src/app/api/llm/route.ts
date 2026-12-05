import { CHAT_MODELS } from "@/lib/chat-models";
import type { LlmRequest } from "@/lib/contract";
import { errorResponse, fail } from "@/lib/server/http";
import { complete } from "@/lib/server/llm";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

const MAX_BODY = 4_000_000;

export async function POST(req: Request): Promise<Response> {
  const text = await req.text();
  if (text.length > MAX_BODY) return fail(413, "Request too large.");
  try {
    const body = JSON.parse(text) as LlmRequest;
    if (!CHAT_MODELS.some((model) => model.id === body.model)) return fail(400, "Unknown model.");
    if (!Array.isArray(body.messages) || body.messages.length > 80 || !Array.isArray(body.tools)) {
      return fail(400, "Bad request.");
    }
    if (body.tools.length > 24) return fail(400, "Too many tools.");
    if (!body.userKey && !takeDaily("llm", visitorIp(req), 150)) {
      return fail(429, "Daily limit of 150 requests reached. Paste your own OpenCode Go key to keep going.");
    }
    return Response.json(await complete(body));
  } catch (error) {
    return errorResponse(error);
  }
}
