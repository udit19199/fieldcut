import { requireSession } from "@/lib/server/auth";
import { llmGate } from "@/lib/server/gates";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { visitorIp } from "@/lib/server/rate-limit";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  return await llmGate(user.id, visitorIp(req), await readJson<unknown>(req, 4_000_000));
});
