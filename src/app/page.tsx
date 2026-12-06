import { Suspense } from "react";
import { Credits } from "@/components/credits";
import { FeatureCard } from "@/components/explore/feature-card";
import { Gallery } from "@/components/explore/gallery-grid";
import { Recent } from "@/components/explore/recent";

export default function ExplorePage() {
  return (
    <div className="flex min-h-dvh flex-col gap-10 px-4 pt-4 pb-60 md:px-6 md:pt-6 md:pb-52">
      <FeatureCard />
      <Gallery />
      <Suspense>
        <Recent />
      </Suspense>
      <footer className="mt-auto border-t border-line-soft pt-5">
        <Credits />
      </footer>
    </div>
  );
}
