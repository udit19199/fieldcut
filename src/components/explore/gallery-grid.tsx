"use client";

import Link from "next/link";
import type { GalleryItem } from "@/lib/contract";
import { formatDuration } from "../format";
import { IconRefresh } from "../icons";
import { ScrubMedia } from "../media/scrub-media";
import { button } from "../ui";

function GalleryCard({ item }: { item: GalleryItem }) {
  return (
    <article className="group mb-5 break-inside-avoid">
      <div
        className="press-soft media-frame relative overflow-hidden rounded-xl bg-raised"
        style={{ aspectRatio: item.aspect.replace(":", " / ") }}
      >
        <ScrubMedia poster={item.poster} source={() => item.src} sizes="(max-width: 768px) 50vw, 360px">
          <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-white tnum">
            {formatDuration(item.durationS)}
          </span>
        </ScrubMedia>
      </div>
      <div className="flex items-start gap-2 px-0.5 pt-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-label font-medium" title={item.prompt}>
            {item.title}
          </h3>
          <p className="truncate text-meta text-faint tnum">
            {item.model} · {item.aspect}
          </p>
        </div>
        <Link href={`/create?from=${encodeURIComponent(item.id)}`} className={button("secondary", "xs")}>
          <IconRefresh size={14} />
          Recreate
        </Link>
      </div>
    </article>
  );
}

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  return (
    <div className="columns-2 gap-3 md:columns-3 xl:columns-4 2xl:columns-5">
      {items.map((item) => (
        <GalleryCard key={item.id} item={item} />
      ))}
    </div>
  );
}
