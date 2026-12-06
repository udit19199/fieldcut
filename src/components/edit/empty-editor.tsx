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
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  const shown = error ?? loadError;

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-bg px-4 py-10 lg:px-10">
      <h1 className="text-h1">Open a clip to edit</h1>
      <div className="grid w-full max-w-[640px] gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onSample}
          className="press-soft card flex flex-col gap-1 overflow-hidden rounded-lg p-1 text-left hover:border-line-strong"
        >
          <span className="media-frame relative block aspect-video overflow-hidden rounded-sm bg-raised">
            <Picture src="/samples/car-fragrance.jpg" alt="" sizes="320px" eager className="object-cover" />
          </span>
          <span className="flex h-9 items-center justify-between gap-2 px-2 text-meta">
            Try the sample advert
            <IconArrowRight />
          </span>
        </button>
        <Files accept="video/*" onFiles={open} className="contents">
          <DropBox
            label="Choose a video"
            className="flex h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-6 text-center text-meta text-soft hover:border-line-strong hover:bg-surface data-dragging:border-line-strong data-dragging:bg-raised sm:h-auto"
          >
            <span className="text-muted">
              <IconUpload />
            </span>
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
                  onClick={() => onOpen(clip)}
                  className="press-soft media-frame relative block aspect-video w-full overflow-hidden rounded-md bg-raised hover:border-line-strong"
                >
                  {clip.posterUrl && (
                    <Picture src={clip.posterUrl} alt="" sizes="160px" className="object-cover" />
                  )}
                  <span className={`absolute bottom-1.5 left-1.5 ${tag} bg-bg/85`}>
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
