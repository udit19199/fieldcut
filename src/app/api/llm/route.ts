import { CHAT_MODELS } from "@/lib/chat-models";
import type { LlmRequest } from "@/lib/contract";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { complete } from "@/lib/server/llm";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

export const POST = handle(async (req) => {
  const body = await readJson<LlmRequest>(req, 4_000_000);
  if (!CHAT_MODELS.some((model) => model.id === body.model)) throw new HttpError(400, "Unknown model.");
  if (!body.userKey && !takeDaily("llm", visitorIp(req), 150)) {
    throw new HttpError(
      429,
      "Daily limit of 150 requests reached. Paste your own OpenCode Go key to keep going.",
    );
  }
  return complete(body);
});
