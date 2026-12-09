import { createToken, listTokens, revokeToken } from "@/lib/server/account";
import { requireSession } from "@/lib/server/auth";
import { assertOwnSite, handle, readJson } from "@/lib/server/http";

export const GET = handle(async (req) => {
  await requireSession(req);
  return { tokens: await listTokens(req.headers) };
});

export const POST = handle(async (req) => {
  assertOwnSite(req);
  const { user } = await requireSession(req);
  const body = await readJson<{ name?: unknown; scopes?: unknown; expires_days?: unknown }>(req, 2_000);
  const token = await createToken(user.id, {
    name: body.name,
    scopes: body.scopes,
    expires_days: body.expires_days === undefined ? 90 : body.expires_days,
  });
  return { token, tokens: await listTokens(req.headers) };
});

export const DELETE = handle(async (req) => {
  assertOwnSite(req);
  await requireSession(req);
  await revokeToken(req.headers, new URL(req.url).searchParams.get("id") ?? "");
  return { tokens: await listTokens(req.headers) };
});
