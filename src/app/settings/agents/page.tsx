import type { Metadata } from "next";
import { headers } from "next/headers";

import { AgentsView } from "@/components/settings/settings-view";
import { listAgents, listTokens } from "@/lib/server/account";
import { SITE } from "@/lib/server/auth";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Agents and tokens" };

export default async function AgentsPage() {
  const { user } = await requirePageUser();
  return <AgentsView origin={SITE} agents={listAgents(user.id)} tokens={await listTokens(await headers())} />;
}
