import { requireSession } from "@/lib/server/auth";
import { hooksGate } from "@/lib/server/gates";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";

export const maxDuration = 120;

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  return await hooksGate(user.id, await readJson<unknown>(req, 40_000));
});
