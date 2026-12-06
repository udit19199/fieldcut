"use client";

import Link from "next/link";
import { Dock } from "../create/dock";
import { Feed } from "../media/feed";
import { button } from "../ui";

function Nothing() {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-3 rounded-xl border border-dashed border-line-strong px-6">
      <div className="flex flex-col gap-1">
        <p className="text-body font-medium">No clips yet</p>
        <p className="text-muted">Generate a shot or upload a clip, then open it in the editor.</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className={button("secondary", "sm")}
          onClick={() => document.getElementById("prompt")?.focus()}
        >
          Write a prompt
        </button>
        <Link href="/library" className={button("ghost", "sm")}>
          Upload a clip
        </Link>
      </div>
    </div>
  );
}

export function Recent() {
  return (
    <section id="recent" aria-labelledby="recent-title" className="scroll-mt-6">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="recent-title" className="text-h2">
          Your recent
        </h2>
        <Link href="/library" className="text-label text-muted hover:text-text">
          See all
        </Link>
      </div>
      <div className="h-[180px]">
        <Feed limit={12} row skeletons={5} empty={<Nothing />} />
      </div>
      <Dock
        onSubmitted={() =>
          requestAnimationFrame(() => document.getElementById("recent")?.scrollIntoView({ block: "nearest" }))
        }
      />
    </section>
  );
}
