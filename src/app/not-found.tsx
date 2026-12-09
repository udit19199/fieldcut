import type { Metadata } from "next";
import Link from "next/link";

import { Still } from "@/components/landing/scene";
import { button } from "@/components/ui";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-[calc(100dvh-var(--nav))] flex-col items-center justify-center gap-6 px-4 text-center">
      <Still take={2} />
      <h1 className="text-h1">Page not found</h1>
      <Link href="/explore" className={button("secondary")}>
        Go to explore
      </Link>
    </div>
  );
}
