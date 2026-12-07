"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useState } from "react";
import { preload } from "react-dom";

import { IntentLink } from "@/components/shell/intent-link";
import { island } from "@/components/ui/island";
import type { GalleryItem } from "@/lib/contract";
import { formatDuration } from "@/lib/format";
import { useHydrated } from "@/lib/store";

import { recreate } from "../create/settings";
import { ScrubMedia } from "../media/scrub-media";
import { button, heading, tag } from "../ui";
import { GALLERY, galleryItems } from "./gallery-data";

const ratio = (item: GalleryItem) => item.aspect.replace(":", " / ");

export interface BeforeToggleProps {
  shown: boolean;
  pinned: boolean;
  onPinned(pinned: boolean): void;
  onHolding(holding: boolean): void;
}

export const TOGGLE =
  "press absolute top-2 right-2 flex h-6 touch-none items-center rounded-sm border px-2 text-tag select-none";

export function toggleState(shown: boolean): string {
  return shown
    ? "border-transparent bg-accent text-accent-ink"
    : "border-line bg-bg/85 text-text opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";
}

const TILE =
  "press-soft media-frame relative overflow-hidden rounded-lg bg-raised group-hover:border-line-strong";

const BeforeToggle = island<BeforeToggleProps>(
  async () => await import("./before-toggle"),
  ({ shown }) => (
    <button type="button" className={`${TOGGLE} ${toggleState(shown)}`}>
      {shown ? "Showing before" : "See before"}
    </button>
  ),
);

function Length({ seconds }: { seconds: number }) {
  return (
    <span className={`pointer-events-none absolute bottom-2 left-2 ${tag()}`}>{formatDuration(seconds)}</span>
  );
}

function GeneratedCard({ item, eager }: { item: GalleryItem; eager: boolean }) {
  return (
    <article className="group mb-6 break-inside-avoid" title={`${item.model} · ${item.aspect}`}>
      <div className={TILE} style={{ aspectRatio: ratio(item) }}>
        <ScrubMedia
          poster={item.poster}
          source={item.src}
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 360px"
          eager={eager}
        >
          <Length seconds={item.durationS} />
        </ScrubMedia>
      </div>
      <div className="flex items-center gap-2 pt-3">
        <h3 className="text-meta text-soft min-w-0 flex-1 truncate" title={item.prompt}>
          {item.title}
        </h3>
        <Link
          href="/create"
          onClick={() => {
            recreate(item);
          }}
          className={button("secondary", "xs")}
        >
          Recreate
        </Link>
      </div>
    </article>
  );
}

function BeforeLayer({ src, shown }: { src: string; shown: boolean }) {
  const [wanted, setWanted] = useState(false);
  if (shown && !wanted) {
    setWanted(true);
  }
  const sync = useCallback(
    (element: HTMLVideoElement | null) => {
      if (!element) {
        return;
      }
      if (shown) {
        element.currentTime = 0;
        element.play().catch(() => {});
      } else {
        element.pause();
      }
    },
    [shown],
  );

  if (!wanted) {
    return null;
  }
  return (
    <video
      ref={sync}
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
    <article className="group mb-6 break-inside-avoid">
      <div className={TILE} style={{ aspectRatio: ratio(item) }}>
        <ScrubMedia
          poster={item.poster}
          source={item.src}
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 360px"
          eager={eager}
        >
          <Length seconds={item.durationS} />
        </ScrubMedia>
        <BeforeLayer src={before} shown={shown} />
        <BeforeToggle shown={shown} pinned={pinned} onPinned={setPinned} onHolding={setHolding} />
      </div>
      <div className="flex flex-col items-start gap-3 pt-3">
        <blockquote
          className="text-meta text-soft line-clamp-2 break-words"
          title={`${item.prompt}\n\nEdited by ${item.model}`}
        >
          “{item.prompt}”
        </blockquote>
        <IntentLink
          href={`/edit?gallery=${encodeURIComponent(item.id)}`}
          className={button("secondary", "xs")}
        >
          Try this edit
        </IntentLink>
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

function GalleryGrid({ items }: { items: GalleryItem[] }) {
  return (
    <div className={`gap-4 ${COLUMNS[items.length] ?? "columns-2 md:columns-3 xl:columns-4"}`}>
      {items.map((item, index) =>
        item.kind === "edit" ? (
          item.before && <EditCard key={item.id} item={item} before={item.before} eager={index < 4} />
        ) : (
          <GeneratedCard key={item.id} item={item} eager={index < 4} />
        ),
      )}
    </div>
  );
}

const SKELETON = ["16 / 9", "9 / 16", "16 / 9", "16 / 9", "16 / 9", "9 / 16", "16 / 9", "9 / 16"];

function GallerySkeleton() {
  return (
    <div aria-hidden="true" className="columns-2 gap-4 md:columns-3 xl:columns-4">
      {SKELETON.map((ratio, index) => (
        <div key={`${ratio}-${String(index)}`} className="mb-6 break-inside-avoid">
          <div className="shimmer rounded-lg" style={{ aspectRatio: ratio }} />
          <div className="flex flex-col gap-2 pt-3">
            <div className="bg-raised h-3 w-4/5 rounded-sm" />
            <div className="bg-raised h-7 w-28 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Loaded({ pending }: { pending: Promise<GalleryItem[]> }) {
  const items = use(pending);
  return items.length > 0 && <GallerySection items={items} />;
}

export function Gallery() {
  preload(GALLERY, { as: "fetch", crossOrigin: "anonymous" });
  const pending = useHydrated() ? galleryItems() : null;
  const loading = <GallerySection items={null} />;
  if (!pending) {
    return loading;
  }
  return (
    <Suspense fallback={loading}>
      <Loaded pending={pending} />
    </Suspense>
  );
}

function GallerySection({ items }: { items: GalleryItem[] | null }) {
  return (
    <section aria-labelledby="gallery" aria-busy={items === null}>
      <h2 id="gallery" className={`mb-4 ${heading}`}>
        From the gallery
      </h2>
      {items ? <GalleryGrid items={items} /> : <GallerySkeleton />}
    </section>
  );
}
