import { CHAT_MODELS } from "@/lib/chat-models";

import { runHook } from "./hooks";
import { HttpError } from "./http";
import { complete, editorRequest } from "./llm";
import { dailyAvailable, retryAfterSeconds, siteAvailable, takeDaily, takeSiteDaily } from "./rate-limit";
import { checkHookRequest, checkLlmRequest } from "./validate";
import { readKey } from "./vault";

const USER_DAILY = 150;
const SITE_DAILY = 3000;
const HOOK_USER_DAILY = 20;
const HOOK_SITE_DAILY = 500;

const tooMany = (message: string): never => {
  throw new HttpError(429, message, { "retry-after": String(retryAfterSeconds()) });
};

export async function llmGate(userId: string, input: unknown) {
  const body = checkLlmRequest(input);
  const userKey = readKey(userId, "opencode");
  if (userKey) {
    if (body.model.trim() === "") {
      throw new HttpError(400, "Unknown model.");
    }
  } else if (!CHAT_MODELS.some((model) => model.id === body.model)) {
    throw new HttpError(400, "Unknown model.");
  }
  if (!editorRequest(body)) {
    throw new HttpError(400, "This endpoint only runs the Fieldcut editor agent.");
  }
  if (!userKey && body.tools.length === 0) {
    const first = body.messages[0];
    const framed =
      first?.role === "user" &&
      Array.isArray(first.content) &&
      first.content.some((part) => part.type === "image_url");
    if (!framed) {
      throw new HttpError(400, "Without tools, this endpoint only describes video frames.");
    }
  }
  if (!userKey) {
    takeFreeModel(userId);
  }
  return await complete(body, userKey);
}

export function takeFreeModel(userId: string): void {
  const user = `Daily limit of ${USER_DAILY} requests reached. Paste your own OpenCode Go key to keep going.`;
  const site = "The free model budget for today is used up. Paste your own OpenCode Go key to keep going.";
  if (!dailyAvailable("llm:user", userId, USER_DAILY)) {
    tooMany(user);
  }
  if (!siteAvailable("llm", SITE_DAILY)) {
    tooMany(site);
  }
  if (!takeDaily("llm:user", userId, USER_DAILY)) {
    tooMany(user);
  }
  if (!takeSiteDaily("llm", SITE_DAILY)) {
    tooMany(site);
  }
}

export async function hooksGate(userId: string, input: unknown) {
  const body = checkHookRequest(input);
  const user = `Daily limit of ${HOOK_USER_DAILY} hook requests reached. Try again tomorrow.`;
  const site = "The free hook budget for today is used up. Try again tomorrow.";
  if (!dailyAvailable("hooks:user", userId, HOOK_USER_DAILY)) {
    tooMany(user);
  }
  if (!siteAvailable("hooks", HOOK_SITE_DAILY)) {
    tooMany(site);
  }
  if (!takeDaily("hooks:user", userId, HOOK_USER_DAILY)) {
    tooMany(user);
  }
  if (!takeSiteDaily("hooks", HOOK_SITE_DAILY)) {
    tooMany(site);
  }
  return await runHook(body);
}
