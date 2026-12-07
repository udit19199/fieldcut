import type { Metadata } from "next";
import { Suspense } from "react";

import { Studio } from "@/components/create/studio";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Create" };

export default async function CreatePage() {
  await requirePageUser();
  return (
    <Suspense>
      <Studio />
    </Suspense>
  );
}
