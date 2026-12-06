"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatDuration } from "../format";
import { IconArrowRight, IconHooks } from "../icons";
import { Picture } from "../picture";
import { button } from "../ui";

export type SampleFacts = { brand: string; durationSeconds: number; shots: unknown[] };

export function FeatureCard({ facts }: { facts: SampleFacts | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = requestIdleCallback(() => setSrc("/samples/car-fragrance.mp4"), { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) element.play().catch(() => undefined);
      else element.pause();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="media-frame relative isolate flex min-h-[300px] overflow-hidden rounded-2xl bg-surface md:min-h-[216px]">
      <Picture
        src="/samples/car-fragrance.jpg"
        alt=""
        eager
        sizes="(max-width: 768px) 100vw, 1400px"
        className="-z-30 object-cover"
      />
      <video
        ref={video}
        src={src ?? undefined}
        muted
        loop
        playsInline
        autoPlay
        preload="none"
        onPlaying={() => setPlaying(true)}
        className={`absolute inset-0 -z-20 size-full object-cover transition-opacity duration-500 ${playing ? "opacity-100" : "opacity-0"}`}
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/55 to-black/5 md:bg-linear-to-r md:from-black/85 md:via-black/45 md:to-transparent" />
      <div className="mt-auto flex max-w-xl flex-col gap-3 p-5 md:my-auto md:px-8 md:py-6">
        <p className="flex items-center gap-2 text-caps font-medium text-white/70 uppercase tnum">
          <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-2 py-1 text-white backdrop-blur-sm">
            <IconHooks size={12} />
            Hook Lab
          </span>
          <span className="hidden sm:inline">
            {facts
              ? `Sample advert · ${facts.brand} · ${formatDuration(facts.durationSeconds)} · ${facts.shots.length} shots`
              : "Sample advert"}
          </span>
        </p>
        <h1 className="text-[28px] leading-[1.08] font-semibold tracking-[-0.03em] md:text-[34px]">
          One advert, three openings
        </h1>
        <p className="max-w-[52ch] text-[14px] leading-[21px] text-white/75">
          An open model writes three different first 3 seconds for this advert, cuts each one in FilmCraft,
          and ranks them by how well they hold attention.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/edit?sample=car-fragrance&lab=1" className={button("primary")}>
            Cut 3 hooks
            <IconArrowRight size={16} />
          </Link>
          <Link
            href="/edit?sample=car-fragrance"
            className={`${button("secondary")} bg-white/10 shadow-none backdrop-blur-sm hover:bg-white/15`}
          >
            Open in editor
          </Link>
        </div>
      </div>
    </section>
  );
}
