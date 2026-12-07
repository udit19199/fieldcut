import { requireSession } from "@/lib/server/auth";
import { runHook } from "@/lib/server/hooks";
import { assertSameOrigin, HttpError, handle, readJson } from "@/lib/server/http";
import {
  dailyAvailable,
  retryAfterSeconds,
  siteAvailable,
  takeDaily,
  takeSiteDaily,
  visitorIp,
} from "@/lib/server/rate-limit";
import { checkHookRequest } from "@/lib/server/validate";

export const maxDuration = 120;

const VISITOR_DAILY = 20;
const USER_DAILY = 20;
const SITE_DAILY = 500;

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body = checkHookRequest(await readJson<unknown>(req, 40_000));
  const ip = visitorIp(req);
  if (!dailyAvailable("hooks", ip, VISITOR_DAILY) || !dailyAvailable("hooks:user", user.id, USER_DAILY)) {
    throw new HttpError(429, `Daily limit of ${VISITOR_DAILY} hook requests reached. Try again tomorrow.`, {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  if (!siteAvailable("hooks", SITE_DAILY)) {
    throw new HttpError(429, "The free hook budget for today is used up. Try again tomorrow.", {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  if (!takeDaily("hooks", ip, VISITOR_DAILY) || !takeDaily("hooks:user", user.id, USER_DAILY)) {
    throw new HttpError(429, `Daily limit of ${VISITOR_DAILY} hook requests reached. Try again tomorrow.`, {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  if (!takeSiteDaily("hooks", SITE_DAILY)) {
    throw new HttpError(429, "The free hook budget for today is used up. Try again tomorrow.", {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  return await runHook(body);
});
