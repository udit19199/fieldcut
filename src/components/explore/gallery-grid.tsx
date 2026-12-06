"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import type { GalleryItem } from "@/lib/contract";
import { formatDuration } from "../format";
import { IconRefresh, IconScissors } from "../icons";
import { island } from "../island";
import { ScrubMedia } from "../media/scrub-media";
import { button } from "../ui";

const ratio = (item: GalleryItem) => item.aspect.replace(":", " / ");

export type BeforeToggleProps = {
  shown: boolean;
  pinned: boolean;
  onPinned(pinned: boolean): void;
  onHolding(holding: boolean): void;
};

export const TOGGLE =
  "press absolute top-2 right-2 h-7 touch-none rounded-full px-2.5 text-meta font-medium select-none";

const BeforeToggle = island<BeforeToggleProps>(
  () => import("./before-toggle"),
  ({ shown }) => (
    <button type="button" className={`${TOGGLE} bg-black/60 text-white`}>
      {shown ? "Showing before" : "See before"}
    </button>
  ),
);

function Length({ seconds }: { seconds: number }) {
  return (
    <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-white tnum">
      {formatDuration(seconds)}
    </span>
  );
}

function GeneratedCard({ item, eager }: { item: GalleryItem; eager: boolean }) {
  return (
    <article className="group mb-5 break-inside-avoid">
      <div
        className="press-soft media-frame relative overflow-hidden rounded-xl bg-raised"
        style={{ aspectRatio: ratio(item) }}
      >
        <ScrubMedia
          poster={item.poster}
          source={() => item.src}
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 360px"
          eager={eager}
        >
          <Length seconds={item.durationS} />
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

function BeforeLayer({ src, shown }: { src: string; shown: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [wanted, setWanted] = useState(false);
  if (shown && !wanted) setWanted(true);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (shown) {
      element.currentTime = 0;
      element.play().catch(() => undefined);
    } else element.pause();
  }, [shown]);

  if (!wanted) return null;
  return (
    <video
      ref={video}
      src={src}
      muted
      loop
      playsInline
      autoPlay
      preload="auto"
      className={`pointer-events-none absolute inset-0 size-full bg-black object-cover transition-opacity duration-(--duration-exit) ${shown ? "opacity-100" : "opacity-0"}`}
    />
  );
}

function EditCard({ item, before, eager }: { item: GalleryItem; before: string; eager: boolean }) {
  const [holding, setHolding] = useState(false);
  const [pinned, setPinned] = useState(false);
  const shown = holding || pinned;

  return (
    <article className="group mb-5 break-inside-avoid">
      <div
        className="press-soft media-frame relative overflow-hidden rounded-xl bg-raised"
        style={{ aspectRatio: ratio(item) }}
      >
        <ScrubMedia
          poster={item.poster}
          source={() => item.src}
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 360px"
          eager={eager}
        >
          <Length seconds={item.durationS} />
        </ScrubMedia>
        <BeforeLayer src={before} shown={shown} />
        <BeforeToggle shown={shown} pinned={pinned} onPinned={setPinned} onHolding={setHolding} />
      </div>
      <div className="flex flex-col gap-2 px-0.5 pt-2.5">
        <blockquote className="line-clamp-3 text-label break-words" title={item.prompt}>
          “{item.prompt}”
        </blockquote>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <p
            className="min-w-0 flex-1 basis-full truncate text-meta text-faint tnum sm:basis-0"
            title={`Edited by ${item.model}`}
          >
            Edited by {item.model} · {formatDuration(item.durationS)}
          </p>
          <Link href={`/edit?gallery=${encodeURIComponent(item.id)}`} className={button("secondary", "xs")}>
            <IconScissors size={14} />
            Try this edit
          </Link>
        </div>
      </div>
    </article>
  );
}

const COLUMNS: Record<number, string> = {
  1: "columns-1 md:w-1/2 xl:w-1/3",
  2: "columns-2 xl:w-2/3",
  3: "columns-2 md:columns-3",
  6: "columns-2 md:columns-3",
  9: "columns-2 md:columns-3",
};

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  return (
    <div className={`gap-3 ${COLUMNS[items.length] ?? "columns-2 md:columns-3 xl:columns-4"}`}>
      {items.map((item, index) =>
        item.kind !== "edit" ? (
          <GeneratedCard key={item.id} item={item} eager={index < 4} />
        ) : (
          item.before && <EditCard key={item.id} item={item} before={item.before} eager={index < 4} />
        ),
      )}
    </div>
  );
}

const SKELETON = ["16 / 9", "9 / 16", "16 / 9", "16 / 9", "16 / 9", "9 / 16", "16 / 9", "9 / 16"];

function GallerySkeleton() {
  return (
    <div aria-hidden="true" className="columns-2 gap-3 md:columns-3 xl:columns-4">
      {SKELETON.map((ratio, index) => (
        <div key={`${ratio}-${String(index)}`} className="mb-5 break-inside-avoid">
          <div className="shimmer rounded-xl" style={{ aspectRatio: ratio }} />
          <div className="flex flex-col gap-1.5 px-0.5 pt-2.5">
            <div className="h-3 w-4/5 rounded bg-raised" />
            <div className="h-2.5 w-1/2 rounded bg-raised" />
          </div>
        </div>
      ))}
    </div>
  );
}

const SOURCE = "/samples/gallery.json";

export function Gallery() {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  preload(SOURCE, { as: "fetch", crossOrigin: "anonymous" });

  useEffect(() => {
    fetch(SOURCE)
      .then((response) => (response.ok ? (response.json() as Promise<GalleryItem[]>) : []))
      .then(setItems, () => setItems([]));
  }, []);

  if (items?.length === 0) return null;
  const all = items ?? [];
  const edits = all.filter((item) => item.kind === "edit").length;
  const counts = [
    edits > 0 ? `${edits} ${edits === 1 ? "edit" : "edits"} by the agent` : null,
    all.length > edits ? `${all.length - edits} generated` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section aria-labelledby="gallery" aria-busy={items === null}>
      <div className="mb-3 flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between">
        <h2 id="gallery" className="text-h2">
          From the gallery
        </h2>
        <span className="text-label text-faint tnum">
          {counts}
          {items && <span className="max-md:hidden"> · hover to preview</span>}
        </span>
      </div>
      {items ? <GalleryGrid items={items} /> : <GallerySkeleton />}
    </section>
  );
}
