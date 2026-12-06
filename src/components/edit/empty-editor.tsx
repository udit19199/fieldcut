"use client";

import Link from "next/link";
import { useState } from "react";
import type { Clip } from "@/lib/contract";
import { clipFromFile, saveClip } from "@/lib/library";
import { addClip } from "../create/use-generation";
import { DropBox, Files } from "../drop-zone";
import { formatDuration } from "../format";
import { IconArrowRight, IconUpload } from "../icons";
import { useLibrary } from "../media/feed";
import { Picture } from "../picture";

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
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  const shown = error ?? loadError;

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-8 bg-bg px-4 py-10 lg:px-10">
      <div className="flex w-full max-w-[640px] flex-col gap-2 text-center">
        <h1 className="text-h1">Open a clip to edit</h1>
        <p className="text-muted">
          Tell an open model what to change and it edits in FilmCraft. Hook Lab cuts new openings.
        </p>
      </div>
      <div className="grid w-full max-w-[640px] gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onSample}
          className="press-soft group card media-frame relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-xl p-4 text-left sm:aspect-[4/3]"
        >
          <Picture
            src="/samples/car-fragrance.jpg"
            alt=""
            sizes="320px"
            eager
            className="-z-10 object-cover"
          />
          <span className="absolute inset-0 bg-linear-to-t from-black/90 via-black/30 to-transparent" />
          <span className="relative flex flex-col gap-1">
            <span className="text-caps font-medium text-white/70 uppercase">Sample advert · 0:20</span>
            <span className="flex items-center gap-1.5 text-body font-medium text-white">
              Try the sample advert
              <IconArrowRight size={16} />
            </span>
          </span>
        </button>
        <Files accept="video/*" onFiles={open} className="contents">
          <DropBox
            label="Choose a video"
            className="flex h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong px-6 text-center hover:bg-surface data-dragging:border-accent data-dragging:bg-accent/10 sm:aspect-[4/3] sm:h-auto"
          >
            <span className="text-faint">
              <IconUpload size={24} />
            </span>
            <span className="text-body font-medium pointer-coarse:hidden">Drop a video</span>
            <span className="text-meta text-muted pointer-coarse:hidden">or click to choose a file</span>
            <span className="hidden text-body font-medium pointer-coarse:inline">Choose a video</span>
          </DropBox>
        </Files>
      </div>
      {shown && <p className="text-danger">{shown}</p>}
      {booting && <p className="text-meta text-faint">{booting}</p>}
      {library.length > 0 && (
        <section className="flex w-full max-w-[640px] flex-col gap-3" aria-labelledby="from-library">
          <div className="flex items-baseline justify-between">
            <h2 id="from-library" className="text-label font-medium">
              From your library
            </h2>
            <Link href="/library" className="text-label text-muted hover:text-text">
              See all
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {library.slice(0, 4).map((clip) => (
              <li key={clip.id}>
                <button
                  type="button"
                  onClick={() => onOpen(clip)}
                  className="press-soft media-frame relative block aspect-video w-full overflow-hidden rounded-lg bg-raised"
                >
                  {clip.posterUrl && (
                    <Picture src={clip.posterUrl} alt="" sizes="160px" className="object-cover" />
                  )}
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-1.5 py-0.5 font-mono text-[11px] leading-none tnum">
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
