import { requireSession } from "@/lib/server/auth";
import { assertOwnSite, handle, readJson } from "@/lib/server/http";
import { setCap, spendingView } from "@/lib/server/spend";

export const GET = handle(async (req) => {
  const { user } = await requireSession(req);
  return spendingView(user.id);
});

export const PUT = handle(async (req) => {
  assertOwnSite(req);
  const { user } = await requireSession(req);
  const body = await readJson<{ daily_cap_usd?: unknown }>(req, 1_000);
  setCap(user.id, Number(body.daily_cap_usd));
  return spendingView(user.id);
});
