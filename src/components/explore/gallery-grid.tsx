"use client";

import Link from "next/link";
import type { PointerEvent } from "react";
import type { GalleryItem } from "@/lib/contract";
import { formatDuration } from "../format";
import { button } from "../ui";

function play(event: PointerEvent<HTMLVideoElement>) {
  if (event.pointerType === "mouse") event.currentTarget.play().catch(() => undefined);
}

function rewind(event: PointerEvent<HTMLVideoElement>) {
  event.currentTarget.pause();
  event.currentTarget.currentTime = 0;
}

function GalleryCard({ item }: { item: GalleryItem }) {
  return (
    <article className="mb-6 break-inside-avoid">
      <div
        className="media-frame relative overflow-hidden rounded-2xl bg-surface"
        style={{ aspectRatio: item.aspect.replace(":", " / ") }}
      >
        <video
          className="size-full object-cover"
          src={item.src}
          poster={item.poster}
          muted
          loop
          playsInline
          preload="metadata"
          onPointerEnter={play}
          onPointerLeave={rewind}
        />
      </div>
      <div className="flex items-center justify-between gap-3 px-1 pt-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium">{item.title}</h3>
          <p className="truncate text-xs text-muted tabular-nums">
            {item.model} · {formatDuration(item.durationS)}
          </p>
        </div>
        <Link href={`/create?from=${encodeURIComponent(item.id)}`} className={button("secondary", "sm")}>
          Recreate
        </Link>
      </div>
    </article>
  );
}

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  return (
    <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 2xl:columns-4">
      {items.map((item) => (
        <GalleryCard key={item.id} item={item} />
      ))}
    </div>
  );
}
