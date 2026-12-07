"use client";

import { useState } from "react";

import { IntentLink } from "@/components/shell/intent-link";
import { Picture } from "@/components/ui/picture";

import { button } from "../ui";

function autoplay(element: HTMLVideoElement) {
  const id = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : window.setTimeout(() => {
        element.setAttribute("src", "/samples/car-fragrance.mp4");
      }, 1500);
  const observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      element.play().catch(() => {});
    } else {
      element.pause();
    }
  });
  observer.observe(element);
  return () => {
    window.clearTimeout(id);
    observer.disconnect();
  };
}

export function FeatureCard() {
  const [playing, setPlaying] = useState(false);

  return (
    <section className="border-line-soft grid content-center gap-8 border-b py-8 md:min-h-[calc(100dvh-var(--nav)-48px)] md:grid-cols-[0.82fr_1.18fr] md:gap-10 md:py-10">
      <div className="flex flex-col items-start gap-5">
        <p className="text-tag text-accent font-mono">generate / edit / rank</p>
        <h1 className="max-w-[10ch] text-[clamp(2.6rem,7vw,5rem)] leading-[0.95] font-medium tracking-[-0.06em]">
          edit video by command
        </h1>
        <p className="text-body text-soft max-w-[46ch]">
          Type the change. An open model cuts the video inside FilmCraft, one visible tool call at a time.
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          <IntentLink href="/edit?sample=car-fragrance" className={button("primary")}>
            Edit the sample
          </IntentLink>
          <IntentLink href="/edit?sample=car-fragrance&lab=1" className={button("secondary")}>
            Cut 3 hooks
          </IntentLink>
        </div>
      </div>
      <figure className="card overflow-hidden rounded-md p-1">
        <div className="media-frame relative isolate aspect-video overflow-hidden rounded-sm bg-black">
          <Picture
            src="/samples/car-fragrance.jpg"
            alt=""
            eager
            sizes="(max-width: 768px) 100vw, 700px"
            className="-z-20 object-cover"
          />
          <video
            ref={autoplay}
            muted
            loop
            playsInline
            autoPlay
            preload="none"
            onPlaying={() => {
              setPlaying(true);
            }}
            className={`absolute inset-0 -z-10 size-full object-cover transition-opacity duration-(--duration-panel) ${playing ? "opacity-100" : "opacity-0"}`}
          />
        </div>
        <figcaption className="text-tag text-muted flex h-8 items-center justify-between gap-3 px-2 font-mono">
          <span className="truncate">sample/car-fragrance.mp4</span>
          <span className="tnum">00:20</span>
        </figcaption>
      </figure>
    </section>
  );
}
