import { CHAT_MODELS } from "@/lib/chat-models";
import type { LlmRequest } from "@/lib/contract";
import { requireSession } from "@/lib/server/auth";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { complete, editorRequest } from "@/lib/server/llm";
import { takeDaily, takeSiteDaily, visitorIp } from "@/lib/server/rate-limit";

const VISITOR_DAILY = 150;
const SITE_DAILY = 3000;

export const POST = handle(async (req) => {
  await requireSession(req);
  const body = await readJson<LlmRequest>(req, 4_000_000);
  if (body.userKey) {
    if (typeof body.model !== "string" || body.model.trim() === "") {
      throw new HttpError(400, "Unknown model.");
    }
  } else if (!CHAT_MODELS.some((model) => model.id === body.model)) {
    throw new HttpError(400, "Unknown model.");
  }
  if (!editorRequest(body)) {
    throw new HttpError(400, "This endpoint only runs the Fieldcut editor agent.");
  }
  if (body.userKey) {
    return await complete(body);
  }
  if (!takeDaily("llm", visitorIp(req), VISITOR_DAILY)) {
    throw new HttpError(
      429,
      `Daily limit of ${VISITOR_DAILY} requests reached. Paste your own OpenCode Go key to keep going.`,
    );
  }
  if (!takeSiteDaily("llm", SITE_DAILY)) {
    throw new HttpError(
      429,
      "The free model budget for today is used up. Paste your own OpenCode Go key to keep going.",
    );
  }
  return await complete(body);
});
