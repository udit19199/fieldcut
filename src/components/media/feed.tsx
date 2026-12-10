"use client";

import type { ReactNode } from "react";
import { lazy, Suspense } from "react";

import type { Clip } from "@/lib/contract";
import { useStore } from "@/lib/store";

import { jobs, library } from "../create/use-generation";
import { FRAME } from "../ui";

const FeedList = lazy(async () => await import("./feed-list"));

export const GRID =
  "grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-3 [&>li]:[contain-intrinsic-size:auto_260px] [&>li]:[content-visibility:auto]";
const ROW =
  "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 md:-mx-6 md:scroll-px-6 md:px-6 [&>li]:w-[240px] [&>li]:shrink-0 [&>li]:snap-start";

export function SkeletonCard() {
  return (
    <div className="flex flex-col gap-3">
      <div className={`${FRAME} shimmer`} />
      <div className="flex flex-col gap-1.5">
        <div className="bg-raised h-3 w-3/4 rounded-sm" />
        <div className="bg-raised h-2.5 w-1/2 rounded-sm" />
      </div>
    </div>
  );
}

export function useLibrary(): Clip[] | null {
  return useStore(library);
}

export function Feed({
  keep = () => true,
  limit = Number.POSITIVE_INFINITY,
  skeletons = 4,
  row = false,
  label = "Your clips",
  firstPaint = false,
  empty,
}: {
  keep?(clip: Clip): boolean;
  limit?: number;
  skeletons?: number;
  row?: boolean;
  label?: string;
  firstPaint?: boolean;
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

  if (clips === null) {
    return skeleton;
  }
  const shown = clips.filter(keep).slice(0, Math.max(0, limit - pending.length));
  if (pending.length === 0 && shown.length === 0) {
    return empty;
  }

  return (
    <Suspense fallback={skeleton}>
      <FeedList
        pending={pending}
        clips={shown}
        label={label}
        className={row ? ROW : GRID}
        firstPaint={firstPaint}
      />
    </Suspense>
  );
}
