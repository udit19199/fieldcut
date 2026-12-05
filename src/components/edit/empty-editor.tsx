"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Clip } from "@/lib/contract";
import { clipFromFile, listClips, saveClip } from "@/lib/library";
import type { EditSession } from "@/lib/session";
import { DropZone } from "../drop-zone";
import { formatDuration } from "../format";
import { IconUpload } from "../icons";
import { Picture } from "../picture";
import { button, label } from "../ui";
import { SAMPLE_NAME, sampleClip } from "./sample";

export function EmptyEditor({ session, loadError }: { session: EditSession; loadError: string | null }) {
  const [library, setLibrary] = useState<Clip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const ready = session.status === "ready";

  useEffect(() => {
    listClips().then((clips) => setLibrary(clips.filter((clip) => clip.blob.type.startsWith("video/"))));
  }, []);

  async function open(files: File[]) {
    const file = files.find((candidate) => candidate.type.startsWith("video/"));
    if (!file) {
      setError("Choose a video file.");
      return;
    }
    try {
      const clip = await clipFromFile(file, "upload");
      await saveClip(clip);
      setError(null);
      session.loadClip(clip);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  async function openSample() {
    try {
      session.loadClip(await sampleClip(SAMPLE_NAME));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  const shown = error ?? loadError;

  return (
    <div className="flex flex-col items-center gap-8 bg-bg px-4 py-10 wide:absolute wide:inset-0 wide:z-10 wide:justify-center wide:px-10">
      <div className="flex w-full max-w-xl flex-col gap-5">
        <DropZone
          accept="video/*"
          onFiles={open}
          className={`flex min-h-56 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line-strong px-6 text-center ${ready ? "" : "pointer-events-none opacity-50"}`}
          overClassName="border-accent bg-accent/10"
        >
          <span className="text-faint">
            <IconUpload size={28} />
          </span>
          <span className="text-base font-medium">Drop a video to edit</span>
          <span className="text-sm text-muted">or click to choose a file</span>
        </DropZone>
        <div className="flex items-center justify-center gap-3">
          <button type="button" disabled={!ready} className={button("primary")} onClick={openSample}>
            Try the sample ad
          </button>
          {!ready && <p className="text-sm text-muted">Starting the editor…</p>}
        </div>
        {shown && <p className="text-center text-sm text-danger">{shown}</p>}
      </div>
      {library.length > 0 && (
        <section className="flex w-full max-w-xl flex-col gap-3" aria-label="Your library">
          <div className="flex items-center justify-between">
            <h2 className={label}>Your library</h2>
            <Link href="/library" className="text-[13px] text-muted underline underline-offset-4">
              All clips
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {library.slice(0, 6).map((clip) => (
              <li key={clip.id}>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => session.loadClip(clip)}
                  className="press-soft media-frame relative block aspect-video w-full overflow-hidden rounded-xl bg-surface disabled:opacity-50"
                >
                  {clip.posterUrl && (
                    <Picture src={clip.posterUrl} alt="" className="size-full object-cover" />
                  )}
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 font-mono text-[11px] tabular-nums">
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
