import type { Metadata } from "next";

import { SettingsView } from "@/components/settings/settings-view";
import { requirePageUser } from "@/lib/server/page-auth";
import { spendingView } from "@/lib/server/spend";
import { listKeys } from "@/lib/server/vault";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user } = await requirePageUser();
  return <SettingsView keys={listKeys(user.id)} spending={spendingView(user.id)} />;
}
