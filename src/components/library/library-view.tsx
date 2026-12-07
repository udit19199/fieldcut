"use client";

import { island } from "@/components/ui/island";

import { GRID, SkeletonCard } from "../media/feed";

export const LibraryView = island<Record<string, never>>(
  async () => await import("./library-page"),
  () => (
    <div className="px-4 pt-5 md:px-6 md:pt-6">
      <h1 className="text-h1 mb-6 flex h-10 items-center">Library</h1>
      <ul aria-hidden="true" className={GRID}>
        {Array.from({ length: 8 }, (_, index) => (
          <li key={String(index)}>
            <SkeletonCard />
          </li>
        ))}
      </ul>
    </div>
  ),
);
