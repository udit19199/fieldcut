import type { Metadata } from "next";
import { Suspense } from "react";

import { EditPage } from "@/components/edit/edit-page";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Edit" };

export default async function EditRoute() {
  await requirePageUser();
  return (
    <Suspense>
      <EditPage />
    </Suspense>
  );
}
