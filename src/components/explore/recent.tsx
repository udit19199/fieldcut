"use client";

import Link from "next/link";

import { useStore } from "@/lib/store";

import { Dock } from "../create/dock";
import { jobs } from "../create/use-generation";
import { Feed, useLibrary } from "../media/feed";
import { heading } from "../ui";

export function Recent() {
  const clips = useLibrary();
  const pending = useStore(jobs).length;
  const shown = pending > 0 || (clips?.length ?? 0) > 0;
  return (
    <>
      {shown && (
        <section id="recent" aria-labelledby="recent-title" className="fade-in scroll-mt-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 id="recent-title" className={heading}>
              Your recent
            </h2>
            <Link href="/library" className="text-meta text-muted hover:text-text">
              See all
            </Link>
          </div>
          <Feed limit={12} row label="Your recent clips" empty={null} />
        </section>
      )}
      <Dock
        onSubmitted={() =>
          requestAnimationFrame(() => document.querySelector("#recent")?.scrollIntoView({ block: "nearest" }))
        }
      />
    </>
  );
}
