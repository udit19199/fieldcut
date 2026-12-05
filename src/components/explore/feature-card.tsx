"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { formatDuration } from "../format";
import { button } from "../ui";

export type SampleFacts = { brand: string; durationSeconds: number; shots: unknown[] };

export function FeatureCard({ facts }: { facts: SampleFacts | null }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.current?.pause();
  }, []);

  return (
    <section className="card media-frame relative isolate flex min-h-[460px] overflow-hidden rounded-[28px] md:min-h-[540px]">
      <video
        ref={video}
        className="absolute inset-0 -z-20 size-full object-cover"
        src="/samples/car-fragrance.mp4"
        poster="/samples/car-fragrance.jpg"
        autoPlay
        muted
        loop
        playsInline
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/60 to-black/10 md:bg-linear-to-r md:from-black/90 md:via-black/55 md:to-black/0" />
      <div className="mt-auto flex max-w-xl flex-col gap-4 p-6 md:my-auto md:p-14">
        <p className="text-xs font-medium tracking-[0.08em] text-muted uppercase tabular-nums">
          {facts
            ? `Sample advert · ${facts.brand} · ${formatDuration(facts.durationSeconds)} · ${facts.shots.length} shots`
            : "Sample advert"}
        </p>
        <h1 className="text-balance text-[40px] leading-[1.02] font-semibold tracking-[-0.035em] md:text-6xl">
          One advert, three openings
        </h1>
        <p className="max-w-[48ch] text-pretty text-base text-muted">
          Fieldcut writes three different first 3 seconds for this car freshener advert, cuts each one in the
          editor, and ranks them.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/edit?sample=car-fragrance&lab=1" className={button("primary")}>
            Cut 3 hooks
          </Link>
          <Link href="/edit?sample=car-fragrance" className={button("secondary")}>
            Open in editor
          </Link>
        </div>
      </div>
    </section>
  );
}
