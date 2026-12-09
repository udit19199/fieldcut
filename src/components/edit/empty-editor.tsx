"use client";

import Link from "next/link";
import { useState } from "react";

import { DropBox, Files } from "@/components/ui/drop-zone";
import { Picture } from "@/components/ui/picture";
import type { Clip } from "@/lib/contract";
import { formatDuration } from "@/lib/format";
import { clipFromFile, saveClip } from "@/lib/library";

import { addClip } from "../create/use-generation";
import { useLibrary } from "../media/feed";
import { tag } from "../ui";

export function EmptyEditor({
  onOpen,
  onSample,
  loadError,
  booting,
}: {
  onOpen(clip: Clip): void;
  onSample(): void;
  loadError: string | null;
  booting: string | null;
}) {
  const clips = useLibrary();
  const library = (clips ?? []).filter((clip) => clip.blob.type.startsWith("video/"));
  const [error, setError] = useState<string | null>(null);

  async function open(files: File[]) {
    const file = files.find((candidate) => candidate.type.startsWith("video/"));
    if (!file) {
      setError("Choose a video file.");
      return;
    }
    try {
      const clip = await clipFromFile(file, "upload");
      await saveClip(clip);
      addClip(clip);
      setError(null);
      onOpen(clip);
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
    }
  }

  const shown = error ?? loadError;

  return (
    <div className="bg-bg flex min-h-full flex-col items-center justify-center gap-6 px-4 py-10 lg:px-10">
      <h1 className="text-h1">Open a clip to edit</h1>
      <div className="grid w-full max-w-[640px] gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onSample}
          className="press-soft card hover:border-line-strong flex flex-col gap-1 overflow-hidden rounded-lg p-1 text-left"
        >
          <span className="media-frame bg-raised relative block aspect-video overflow-hidden rounded-sm">
            <Picture src="/samples/car-fragrance.jpg" alt="" sizes="320px" eager className="object-cover" />
          </span>
          <span className="text-meta flex h-9 items-center justify-between gap-2 px-2">
            Try the sample advert
          </span>
        </button>
        <Files accept="video/*" onFiles={open} className="contents">
          <DropBox
            label="Choose a video"
            className="border-line text-meta text-soft hover:border-line-strong hover:bg-surface data-dragging:border-line-strong data-dragging:bg-raised flex h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 text-center sm:h-auto"
          >
            <span className="pointer-coarse:hidden">Drop a video</span>
            <span className="hidden pointer-coarse:inline">Choose a video</span>
          </DropBox>
        </Files>
      </div>
      {shown && <p className="text-meta text-danger">{shown}</p>}
      {booting && <p className="text-tag text-muted">{booting}</p>}
      {library.length > 0 && (
        <section className="flex w-full max-w-[640px] flex-col gap-3" aria-labelledby="from-library">
          <div className="flex items-baseline justify-between">
            <h2 id="from-library" className="text-meta font-medium">
              From your library
            </h2>
            <Link href="/library" className="text-meta text-muted hover:text-text">
              See all
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {library.slice(0, 4).map((clip) => (
              <li key={clip.id}>
                <button
                  type="button"
                  onClick={() => {
                    onOpen(clip);
                  }}
                  className="press-soft media-frame bg-raised hover:border-line-strong relative block aspect-video w-full overflow-hidden rounded-media"
                >
                  {clip.posterUrl && (
                    <Picture src={clip.posterUrl} alt="" sizes="160px" className="object-cover" />
                  )}
                  <span className={`absolute bottom-1.5 left-1.5 ${tag()}`}>
                    {formatDuration(clip.durationS)}
                  </span>
                  <span className="sr-only">Open {clip.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
