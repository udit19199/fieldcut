import type { Metadata } from "next";

import { AgentsView } from "@/components/settings/settings-view";
import { SITE } from "@/lib/server/auth";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Agents and tokens" };

export default async function AgentsPage() {
  await requirePageUser();
  return <AgentsView origin={SITE} />;
}
