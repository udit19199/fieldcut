import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { Credits } from "@/components/credits";
import { FeatureCard, type SampleFacts } from "@/components/explore/feature-card";
import { GalleryGrid } from "@/components/explore/gallery-grid";
import type { GalleryItem } from "@/lib/contract";

export const dynamic = "force-dynamic";

async function readSample<T>(name: string): Promise<T> {
  const file = path.join(process.cwd(), "public", "samples", name);
  return JSON.parse(await readFile(file, "utf8")) as T;
}

export default async function ExplorePage() {
  const gallery = await readSample<GalleryItem[]>("gallery.json");
  const facts = await readSample<SampleFacts>("car-fragrance.json").catch(() => null);
  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-12 px-4 py-4 md:px-8 md:py-8">
      <FeatureCard facts={facts} />
      {gallery.length > 0 && (
        <section aria-labelledby="gallery">
          <h2 id="gallery" className="mb-5 text-xl font-semibold tracking-[-0.02em]">
            Gallery
          </h2>
          <GalleryGrid items={gallery} />
        </section>
      )}
      <footer className="flex flex-col gap-4 border-t border-line pt-6 pb-4">
        <Credits />
        <Link href="/about" className="text-[13px] text-faint underline underline-offset-4 md:hidden">
          About
        </Link>
      </footer>
    </div>
  );
}
