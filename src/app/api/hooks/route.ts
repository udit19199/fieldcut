import { requireSession } from "@/lib/server/auth";
import { hooksGate } from "@/lib/server/gates";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { visitorIp } from "@/lib/server/rate-limit";

export const maxDuration = 120;

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  return await hooksGate(user.id, visitorIp(req), await readJson<unknown>(req, 40_000));
});
