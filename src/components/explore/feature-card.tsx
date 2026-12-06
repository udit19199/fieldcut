"use client";

import { useState } from "react";
import { IconArrowRight } from "../icons";
import { IntentLink } from "../intent-link";
import { Picture } from "../picture";
import { button } from "../ui";

function autoplay(element: HTMLVideoElement) {
  const id = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : requestIdleCallback(() => element.setAttribute("src", "/samples/car-fragrance.mp4"), { timeout: 1500 });
  const observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) element.play().catch(() => undefined);
    else element.pause();
  });
  observer.observe(element);
  return () => {
    cancelIdleCallback(id);
    observer.disconnect();
  };
}

export function FeatureCard() {
  const [playing, setPlaying] = useState(false);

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
          ref={autoplay}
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
        <h1 className="text-h1">Edit video by typing</h1>
        <p className="max-w-[44ch] text-soft">
          An open model edits this advert in FilmCraft, one visible step at a time.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <IntentLink href="/edit?sample=car-fragrance" className={button("primary")}>
            Edit the sample
            <IconArrowRight />
          </IntentLink>
          <IntentLink href="/edit?sample=car-fragrance&lab=1" className={button("secondary")}>
            Cut 3 hooks
          </IntentLink>
        </div>
      </div>
    </section>
  );
}
