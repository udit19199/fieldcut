import type { HookRequest } from "@/lib/contract";
import { runHook } from "@/lib/server/hooks";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { takeDaily, visitorIp } from "@/lib/server/rate-limit";

export const maxDuration = 120;

export const POST = handle(async (req) => {
  const body = await readJson<HookRequest>(req, 40_000);
  if (!takeDaily("hooks", visitorIp(req), 20)) {
    throw new HttpError(429, "Daily limit of 20 hook requests reached. Try again tomorrow.");
  }
  return runHook(body);
});
