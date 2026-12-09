import type { Scope } from "./auth";
import { auth, authDb, SCOPES } from "./auth";
import { HttpError } from "./http";
import type { Provider } from "./vault";
import { PROVIDERS } from "./vault";

export type TokenView = {
  id: string;
  name: string;
  start: string;
  scopes: string[];
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
};

export type AgentView = { client_id: string; name: string; scopes: string[]; connected_at: string };

const EXPIRY_DAYS = [30, 90, 365];
const MAX_TOKENS = 20;

const consents = authDb.prepare(
  "SELECT k.clientId AS client_id, COALESCE(c.name, 'MCP client') AS name, k.scopes AS scopes, k.createdAt AS connected_at FROM oauthConsent AS k LEFT JOIN oauthClient AS c ON c.clientId = k.clientId WHERE k.userId = ? ORDER BY k.createdAt DESC",
);
const revokeTables = ["oauthConsent", "oauthRefreshToken", "oauthAccessToken"].map((table) =>
  authDb.prepare(`DELETE FROM ${table} WHERE userId = ? AND clientId = ?`),
);

export function providerOf(value: unknown): Provider {
  const found = PROVIDERS.find((provider) => provider === value);
  if (!found) {
    throw new HttpError(400, `Pick a provider: ${PROVIDERS.join(" or ")}.`);
  }
  return found;
}

export function scopesOf(value: unknown): Scope[] {
  const picked = SCOPES.filter((scope) => Array.isArray(value) && value.includes(scope));
  if (picked.length === 0) {
    throw new HttpError(400, "Pick at least one permission.");
  }
  return picked;
}

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

export async function listTokens(headers: Headers): Promise<TokenView[]> {
  const { apiKeys } = await auth.api.listApiKeys({ headers });
  return apiKeys.map((key) => ({
    id: key.id,
    name: key.name ?? "",
    start: key.start ?? "fc_",
    scopes: key.permissions?.fieldcut ?? [],
    created_at: new Date(key.createdAt).toISOString(),
    expires_at: iso(key.expiresAt),
    last_used_at: iso(key.lastRequest),
  }));
}

export async function createToken(
  userId: string,
  { name, scopes, expires_days = 90 }: { name?: unknown; scopes?: unknown; expires_days?: unknown },
): Promise<string> {
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 60) {
    throw new HttpError(400, "Name the token, up to 60 characters.");
  }
  if (expires_days !== null && !EXPIRY_DAYS.includes(Number(expires_days))) {
    throw new HttpError(400, "Pick an expiry of 30, 90 or 365 days, or none.");
  }
  const { held } = authDb
    .prepare("SELECT count(*) AS held FROM apikey WHERE referenceId = ?")
    .get(userId) as {
    held: number;
  };
  if (held >= MAX_TOKENS) {
    throw new HttpError(400, `An account holds at most ${MAX_TOKENS} tokens. Revoke one first.`);
  }
  const key = await auth.api.createApiKey({
    body: {
      userId,
      name: name.trim(),
      permissions: { fieldcut: scopesOf(scopes) },
      ...(expires_days === null ? {} : { expiresIn: Number(expires_days) * 86_400 }),
    },
  });
  return key.key;
}

export async function revokeToken(headers: Headers, keyId: string): Promise<void> {
  await auth.api.deleteApiKey({ body: { keyId }, headers });
}

export const listAgents = (userId: string): AgentView[] =>
  (consents.all(userId) as (Omit<AgentView, "scopes"> & { scopes: string })[]).map((row) => ({
    ...row,
    scopes: (JSON.parse(row.scopes) as string[]).filter((scope) => scope.startsWith("fieldcut:")),
    connected_at: new Date(row.connected_at).toISOString(),
  }));

export function revokeAgent(userId: string, clientId: string): void {
  for (const statement of revokeTables) {
    statement.run(userId, clientId);
  }
}
