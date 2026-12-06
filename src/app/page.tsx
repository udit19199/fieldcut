import { readFile } from "node:fs/promises";
import path from "node:path";
import { Suspense } from "react";
import { Credits } from "@/components/credits";
import { FeatureCard, type SampleFacts } from "@/components/explore/feature-card";
import { Gallery } from "@/components/explore/gallery-grid";
import { Recent } from "@/components/explore/recent";
import { StartRow } from "@/components/explore/start-row";

export const dynamic = "force-dynamic";

async function readSample<T>(name: string): Promise<T> {
  const file = path.join(process.cwd(), "public", "samples", name);
  return JSON.parse(await readFile(file, "utf8")) as T;
}

export default async function ExplorePage() {
  const facts = await readSample<SampleFacts>("car-fragrance.json").catch(() => null);
  return (
    <div className="flex min-h-dvh flex-col gap-10 px-4 pt-4 pb-56 md:px-6 md:pt-6 md:pb-48">
      <div className="flex flex-col gap-3">
        <FeatureCard facts={facts} />
        <StartRow />
      </div>
      <Suspense>
        <Recent />
      </Suspense>
      <Gallery />
      <footer className="mt-auto border-t border-line pt-5">
        <Credits />
      </footer>
    </div>
  );
}
