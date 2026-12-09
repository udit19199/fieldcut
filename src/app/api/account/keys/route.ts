import { providerOf } from "@/lib/server/account";
import { requireSession } from "@/lib/server/auth";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { listKeys, removeKey, saveKey } from "@/lib/server/vault";

export const GET = handle(async (req) => {
  const { user } = await requireSession(req);
  return { keys: listKeys(user.id) };
});

export const PUT = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body = await readJson<{ provider?: unknown; key?: unknown }>(req, 4_000);
  saveKey(user.id, providerOf(body.provider), typeof body.key === "string" ? body.key.trim() : "");
  return { keys: listKeys(user.id) };
});

export const DELETE = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  removeKey(user.id, providerOf(new URL(req.url).searchParams.get("provider")));
  return { keys: listKeys(user.id) };
});
