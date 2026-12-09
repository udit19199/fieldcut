import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { Metadata } from "next";
import { headers } from "next/headers";

import { ConsentView } from "@/components/auth/consent-view";
import { auth } from "@/lib/server/auth";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Allow access" };

const SCOPE_TEXT: Record<string, string> = {
  "fieldcut:read": "See your projects, media and spending",
  "fieldcut:edit": "Edit and export your projects",
  "fieldcut:spend": "Spend on generation with your saved keys, within your daily cap",
  offline_access: "Stay connected until you revoke it",
};

const hostOf = (value: string | null) => (value ? (URL.parse(value)?.host ?? value) : "");

export default async function ConsentPage({ searchParams }: PageProps<"/consent">) {
  const { user } = await requirePageUser();
  const params = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      (Array.isArray(value) ? value : [value ?? ""]).map((item) => [key, item]),
    ),
  );
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  const query = new URLSearchParams([...params].filter(([key]) => signed.has(key)));
  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return <ConsentView expired />;
  }
  const clientId = query.get("client_id") ?? "";
  const client = await auth.api.getOAuthClientPublic({
    query: { client_id: clientId },
    headers: await headers(),
  });
  return (
    <ConsentView
      account={user.email}
      client={client.client_name ?? "An MCP client"}
      clientHost={clientId.startsWith("https://") ? hostOf(clientId) : null}
      redirectHost={hostOf(query.get("redirect_uri"))}
      scopes={(query.get("scope") ?? "").split(" ").flatMap((scope) => SCOPE_TEXT[scope] ?? [])}
      oauthQuery={query.toString()}
    />
  );
}
