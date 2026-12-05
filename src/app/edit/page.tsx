import type { Metadata } from "next";
import { Suspense } from "react";
import { EditPage } from "@/components/edit/edit-page";

export const metadata: Metadata = { title: "Edit" };

export default function EditRoute() {
  return (
    <Suspense>
      <EditPage />
    </Suspense>
  );
}
