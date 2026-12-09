import { requireMcpAuth } from "@better-auth/mcp";

import type { Scope } from "./auth";
import { auth, authDb, RESOURCE, SCOPES, SITE } from "./auth";
import { takeWindow } from "./rate-limit";

export type Agent = { userId: string; scopes: ReadonlySet<string>; client: string };

const CALLS_PER_MINUTE = 120;
const API_TOKEN = /^Bearer (fc_[A-Za-z0-9]{20,128})$/;
const METADATA = `${SITE}/.well-known/oauth-protected-resource/mcp`;

const consent = authDb.prepare(
  "SELECT c.name AS name, k.scopes AS scopes FROM oauthConsent AS k JOIN oauthClient AS c ON c.clientId = k.clientId WHERE k.userId = ? AND k.clientId = ?",
);

const rpcFailure = (status: number, message: string, headers: Record<string, string> = {}) =>
  Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32_001, message } },
    { status, headers: { "cache-control": "no-store", ...headers } },
  );

export const unauthorized = (message: string) =>
  rpcFailure(401, message, {
    "www-authenticate": `Bearer error="invalid_token", resource_metadata="${METADATA}", scope="${SCOPES.join(" ")}"`,
  });

export const insufficientScope = (scope: Scope) =>
  rpcFailure(403, `This connection lacks the ${scope} permission. Reconnect Fieldcut and allow it.`, {
    "www-authenticate": `Bearer error="insufficient_scope", scope="${scope}", resource_metadata="${METADATA}"`,
  });

async function limited(agent: Agent, run: (agent: Agent) => Promise<Response>): Promise<Response> {
  if (!takeWindow("mcp:minute", agent.userId, CALLS_PER_MINUTE, 60_000)) {
    return rpcFailure(
      429,
      `Fieldcut allows ${CALLS_PER_MINUTE} calls a minute per account. Wait a minute and retry.`,
      {
        "retry-after": "60",
      },
    );
  }
  return await run(agent);
}

export async function withAgent(req: Request, run: (agent: Agent) => Promise<Response>): Promise<Response> {
  const token = req.headers.get("authorization")?.match(API_TOKEN)?.[1];
  if (token) {
    const { valid, key } = await auth.api.verifyApiKey({ body: { key: token } });
    if (!valid || !key) {
      return unauthorized(
        "This Fieldcut token is not valid. It may be revoked or expired; make a new one in Fieldcut settings.",
      );
    }
    return await limited(
      {
        userId: key.referenceId,
        scopes: new Set(key.permissions?.fieldcut ?? []),
        client: key.name ?? "API token",
      },
      run,
    );
  }
  return await requireMcpAuth(
    auth,
    async (_request, claims) => {
      const userId = String(claims.sub);
      const client = consent.get(userId, String(claims.client_id)) as
        | { name: string | null; scopes: string }
        | undefined;
      if (!client) {
        return unauthorized("This connection was revoked in Fieldcut settings. Sign in again.");
      }
      return await limited(
        {
          userId,
          scopes: new Set(
            String(claims.scope)
              .split(" ")
              .filter((scope) => (JSON.parse(client.scopes) as string[]).includes(scope)),
          ),
          client: client.name ?? "MCP client",
        },
        run,
      );
    },
    { resource: RESOURCE },
  )(req);
}
