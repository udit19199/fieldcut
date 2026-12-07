import { Suspense } from "react";

import { Gallery } from "@/components/explore/gallery-grid";
import { Recent } from "@/components/explore/recent";

export default function ExplorePage() {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--nav))] w-full max-w-[1280px] flex-col gap-12 px-4 pb-60 md:px-6 md:pb-52">
      <Gallery />
      <Suspense>
        <Recent />
      </Suspense>
    </div>
  );
}
