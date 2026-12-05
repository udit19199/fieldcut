"use client";

import { type ReactNode, useEffect, useState } from "react";
import type { Clip } from "@/lib/contract";
import { PendingTile } from "../create/preview";
import { deleteClip, finished, jobs, library, loadLibrary } from "../create/use-generation";
import { ClipCard, FRAME } from "../library/clip-card";
import { Modal } from "../modal";
import { FullPicture } from "../picture";
import { useStore } from "../store";
import { useObjectUrl } from "../use-object-url";

export const GRID = "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]";
const ROW =
  "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:-mx-6 md:scroll-px-6 md:px-6 [&>li]:w-[240px] [&>li]:shrink-0 [&>li]:snap-start";

function ImageView({ clip, onClose }: { clip: Clip | null; onClose(): void }) {
  const url = useObjectUrl(clip?.blob ?? null);
  return (
    <Modal open={clip !== null} onClose={onClose} label={clip?.name ?? "Image"}>
      {url && (
        <FullPicture
          src={url}
          alt={clip?.prompt ?? clip?.name ?? ""}
          className="h-auto max-h-[88dvh] w-auto max-w-[92vw] rounded-2xl"
        />
      )}
    </Modal>
  );
}

export function SkeletonCard() {
  return (
    <div className="flex flex-col gap-2.5">
      <div className={`${FRAME} shimmer`} />
      <div className="flex flex-col gap-1.5 px-0.5 py-0.5">
        <div className="h-3 w-3/4 rounded bg-raised" />
        <div className="h-2.5 w-1/2 rounded bg-raised" />
      </div>
    </div>
  );
}

export function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function useLibrary(): Clip[] | null {
  const clips = useStore(library);
  useEffect(() => {
    if (library.get() === null) loadLibrary();
  }, []);
  return clips;
}

export function Feed({
  keep = () => true,
  limit = Number.POSITIVE_INFINITY,
  skeletons = 4,
  row = false,
  empty,
}: {
  keep?(clip: Clip): boolean;
  limit?: number;
  skeletons?: number;
  row?: boolean;
  empty: ReactNode;
}) {
  const pending = useStore(jobs);
  const clips = useLibrary();
  const now = useNow();
  const [viewing, setViewing] = useState<Clip | null>(null);

  if (clips === null) {
    return (
      <ul aria-hidden="true" className={`${row ? ROW : GRID} fade-in delay-200`}>
        {Array.from({ length: skeletons }, (_, index) => (
          <li key={String(index)}>
            <SkeletonCard />
          </li>
        ))}
      </ul>
    );
  }
  const shown = clips.filter(keep).slice(0, Math.max(0, limit - pending.length));
  if (pending.length === 0 && shown.length === 0) return empty;

  return (
    <>
      <ul className={row ? ROW : GRID}>
        {pending.map((job) => (
          <li key={job.id}>
            <PendingTile job={job} />
          </li>
        ))}
        {shown.map((clip) => (
          <li key={clip.id}>
            <ClipCard
              clip={clip}
              now={now}
              fresh={finished.has(clip.id)}
              onView={setViewing}
              onRemove={deleteClip}
            />
          </li>
        ))}
      </ul>
      <ImageView clip={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
