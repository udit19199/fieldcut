import { requireSession } from "@/lib/server/auth";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { capUsd, ledger, setCap, spentTodayUsd } from "@/lib/server/spend";

const view = (userId: string) => ({
  daily_cap_usd: capUsd(userId),
  spent_today_usd: spentTodayUsd(userId),
  ledger: ledger(userId, 30),
});

export const GET = handle(async (req) => {
  const { user } = await requireSession(req);
  return view(user.id);
});

export const PUT = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body = await readJson<{ daily_cap_usd?: unknown }>(req, 1_000);
  setCap(user.id, Number(body.daily_cap_usd));
  return view(user.id);
});
