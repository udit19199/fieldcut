import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { apiKey } from "@better-auth/api-key";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";

import { HttpError, SITE } from "./http";

const dbPath =
  process.env.AUTH_DB_PATH?.trim() ||
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "auth.db");

mkdirSync(dirname(dbPath), { recursive: true });

export { SITE };
export const RESOURCE = `${SITE}/mcp`;
export const SCOPES = ["fieldcut:read", "fieldcut:edit", "fieldcut:spend"] as const;
export type Scope = (typeof SCOPES)[number];

export const authDb = new DatabaseSync(dbPath);

export const auth = betterAuth({
  baseURL: SITE,
  database: authDb,
  emailAndPassword: { enabled: true },
  disabledPaths: [
    "/token",
    "/api-key/create",
    "/api-key/get",
    "/api-key/list",
    "/api-key/update",
    "/api-key/delete",
  ],
  logger: { level: "error" },
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  rateLimit: {
    storage: "database",
    customRules: {
      "/sign-up/email": { window: 86_400, max: 10 },
      "/oauth2/register": { window: 86_400, max: 20 },
      "/oauth2/authorize": { window: 60, max: 30 },
    },
  },
  plugins: [
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource: RESOURCE,
      loginPage: "/signin",
      consentPage: "/consent",
      scopes: ["openid", "profile", "offline_access", ...SCOPES],
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      clientRegistrationDefaultApplicationType: "infer",
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
    apiKey({
      defaultPrefix: "fc_",
      maximumNameLength: 60,
      rateLimit: { enabled: false },
      permissions: { defaultPermissions: { fieldcut: [...SCOPES] } },
    }),
  ],
});

await (await auth.$context).runMigrations();

export async function requireSession(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    throw new HttpError(401, "Sign in to continue.");
  }
  return session;
}
