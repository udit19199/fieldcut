import { CHAT_MODELS } from "@/lib/chat-models";

import { runHook } from "./hooks";
import { HttpError } from "./http";
import { complete, editorRequest } from "./llm";
import { dailyAvailable, retryAfterSeconds, siteAvailable, takeDaily, takeSiteDaily } from "./rate-limit";
import { checkHookRequest, checkLlmRequest } from "./validate";

const VISITOR_DAILY = 150;
const USER_DAILY = 150;
const SITE_DAILY = 3000;
const HOOK_VISITOR_DAILY = 20;
const HOOK_USER_DAILY = 20;
const HOOK_SITE_DAILY = 500;

export async function llmGate(userId: string, ip: string, input: unknown) {
  const body = checkLlmRequest(input);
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
  if (!dailyAvailable("llm", ip, VISITOR_DAILY) || !dailyAvailable("llm:user", userId, USER_DAILY)) {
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
  if (!takeDaily("llm", ip, VISITOR_DAILY) || !takeDaily("llm:user", userId, USER_DAILY)) {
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
}

export async function hooksGate(userId: string, ip: string, input: unknown) {
  const body = checkHookRequest(input);
  if (
    !dailyAvailable("hooks", ip, HOOK_VISITOR_DAILY) ||
    !dailyAvailable("hooks:user", userId, HOOK_USER_DAILY)
  ) {
    throw new HttpError(
      429,
      `Daily limit of ${HOOK_VISITOR_DAILY} hook requests reached. Try again tomorrow.`,
      {
        "retry-after": String(retryAfterSeconds()),
      },
    );
  }
  if (!siteAvailable("hooks", HOOK_SITE_DAILY)) {
    throw new HttpError(429, "The free hook budget for today is used up. Try again tomorrow.", {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  if (!takeDaily("hooks", ip, HOOK_VISITOR_DAILY) || !takeDaily("hooks:user", userId, HOOK_USER_DAILY)) {
    throw new HttpError(
      429,
      `Daily limit of ${HOOK_VISITOR_DAILY} hook requests reached. Try again tomorrow.`,
      {
        "retry-after": String(retryAfterSeconds()),
      },
    );
  }
  if (!takeSiteDaily("hooks", HOOK_SITE_DAILY)) {
    throw new HttpError(429, "The free hook budget for today is used up. Try again tomorrow.", {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  return await runHook(body);
}
