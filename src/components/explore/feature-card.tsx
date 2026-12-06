"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconArrowRight } from "../icons";
import { Picture } from "../picture";
import { button } from "../ui";

export function FeatureCard() {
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
    <section className="card grid overflow-hidden rounded-lg p-1 md:grid-cols-[minmax(0,1fr)_minmax(0,480px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <div className="media-frame relative isolate aspect-video overflow-hidden rounded-sm bg-raised md:order-2">
        <Picture
          src="/samples/car-fragrance.jpg"
          alt=""
          eager
          sizes="(max-width: 768px) 100vw, 560px"
          className="-z-20 object-cover"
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
          className={`absolute inset-0 -z-10 size-full object-cover transition-opacity duration-(--duration-panel) ${playing ? "opacity-100" : "opacity-0"}`}
        />
      </div>
      <div className="flex flex-col justify-center gap-3 px-4 pt-5 pb-4 md:px-7 md:py-6">
        <h1 className="text-h1">One advert, three openings</h1>
        <p className="max-w-[44ch] text-soft">
          An open model cuts three openings for this advert and ranks them.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/edit?sample=car-fragrance&lab=1" className={button("primary")}>
            Cut 3 hooks
            <IconArrowRight />
          </Link>
          <Link href="/edit?sample=car-fragrance" className={button("secondary")}>
            Open in editor
          </Link>
        </div>
      </div>
    </section>
  );
}
