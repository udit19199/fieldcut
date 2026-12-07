import type { Metadata } from "next";

import { LibraryView } from "@/components/library/library-view";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage() {
  await requirePageUser();
  return <LibraryView />;
}
