"use client";

import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import type { Clip } from "@/lib/contract";
import { jobs, library, loadLibrary } from "../create/use-generation";
import { useStore } from "../store";
import { FRAME } from "../ui";

const FeedList = lazy(() => import("./feed-list"));

export const GRID =
  "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] [&>li]:[contain-intrinsic-size:auto_220px] [&>li]:[content-visibility:auto]";
const ROW =
  "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:-mx-6 md:scroll-px-6 md:px-6 [&>li]:w-[240px] [&>li]:shrink-0 [&>li]:snap-start";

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
  label = "Your clips",
  empty,
}: {
  keep?(clip: Clip): boolean;
  limit?: number;
  skeletons?: number;
  row?: boolean;
  label?: string;
  empty: ReactNode;
}) {
  const pending = useStore(jobs);
  const clips = useLibrary();
  const skeleton = (
    <ul aria-hidden="true" className={`${row ? ROW : GRID} fade-in delay-200`}>
      {Array.from({ length: skeletons }, (_, index) => (
        <li key={String(index)}>
          <SkeletonCard />
        </li>
      ))}
    </ul>
  );

  if (clips === null) return skeleton;
  const shown = clips.filter(keep).slice(0, Math.max(0, limit - pending.length));
  if (pending.length === 0 && shown.length === 0) return empty;

  return (
    <Suspense fallback={skeleton}>
      <FeedList pending={pending} clips={shown} label={label} className={row ? ROW : GRID} />
    </Suspense>
  );
}
