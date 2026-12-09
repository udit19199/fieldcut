import type { Metadata } from "next";

import { SettingsView } from "@/components/settings/settings-view";
import { SITE } from "@/lib/server/auth";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePageUser();
  return <SettingsView origin={SITE} />;
}
