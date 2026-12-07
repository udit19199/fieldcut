import { CHAT_MODELS } from "@/lib/chat-models";
import { requireSession } from "@/lib/server/auth";
import { assertSameOrigin, HttpError, handle, readJson } from "@/lib/server/http";
import { complete, editorRequest } from "@/lib/server/llm";
import {
  dailyAvailable,
  retryAfterSeconds,
  siteAvailable,
  takeDaily,
  takeSiteDaily,
  visitorIp,
} from "@/lib/server/rate-limit";
import { checkLlmRequest } from "@/lib/server/validate";

const VISITOR_DAILY = 150;
const USER_DAILY = 150;
const SITE_DAILY = 3000;

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body = checkLlmRequest(await readJson<unknown>(req, 4_000_000));
  if (body.userKey) {
    if (body.model.trim() === "") {
      throw new HttpError(400, "Unknown model.");
    }
  } else if (!CHAT_MODELS.some((model) => model.id === body.model)) {
    throw new HttpError(400, "Unknown model.");
  }
  if (!editorRequest(body)) {
    throw new HttpError(400, "This endpoint only runs the Fieldcut editor agent.");
  }
  if (!body.userKey && body.tools.length === 0) {
    const first = body.messages[0];
    const framed =
      first?.role === "user" &&
      Array.isArray(first.content) &&
      first.content.some((part) => part.type === "image_url");
    if (!framed) {
      throw new HttpError(400, "Without tools, this endpoint only describes video frames.");
    }
  }
  if (body.userKey) {
    return await complete(body);
  }
  const ip = visitorIp(req);
  if (!dailyAvailable("llm", ip, VISITOR_DAILY) || !dailyAvailable("llm:user", user.id, USER_DAILY)) {
    throw new HttpError(
      429,
      `Daily limit of ${VISITOR_DAILY} requests reached. Paste your own OpenCode Go key to keep going.`,
      { "retry-after": String(retryAfterSeconds()) },
    );
  }
  if (!siteAvailable("llm", SITE_DAILY)) {
    throw new HttpError(
      429,
      "The free model budget for today is used up. Paste your own OpenCode Go key to keep going.",
      { "retry-after": String(retryAfterSeconds()) },
    );
  }
  if (!takeDaily("llm", ip, VISITOR_DAILY) || !takeDaily("llm:user", user.id, USER_DAILY)) {
    throw new HttpError(
      429,
      `Daily limit of ${VISITOR_DAILY} requests reached. Paste your own OpenCode Go key to keep going.`,
      {
        "retry-after": String(retryAfterSeconds()),
      },
    );
  }
  if (!takeSiteDaily("llm", SITE_DAILY)) {
    throw new HttpError(
      429,
      "The free model budget for today is used up. Paste your own OpenCode Go key to keep going.",
      { "retry-after": String(retryAfterSeconds()) },
    );
  }
  return await complete(body);
});
