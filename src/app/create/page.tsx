import type { Metadata } from "next";
import { Suspense } from "react";
import { Studio } from "@/components/create/studio";

export const metadata: Metadata = { title: "Create" };

export default function CreatePage() {
  return (
    <Suspense>
      <Studio />
    </Suspense>
  );
}
