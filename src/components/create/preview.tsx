"use client";

import Link from "next/link";
import type { Clip } from "@/lib/contract";
import { formatDuration, formatSize } from "../format";
import { Picture } from "../picture";
import { button } from "../ui";
import { useObjectUrl } from "../use-object-url";
import { type ActivePhase, isActive, type Job, useElapsed } from "./use-generation";

const PHASE_TEXT: Record<ActivePhase, string> = {
  submitting: "Sending",
  queued: "Waiting in the queue",
  running: "Generating",
  saving: "Saving to your library",
};

function Result({ clip }: { clip: Clip }) {
  const url = useObjectUrl(clip.blob);
  const isImage = clip.blob.type.startsWith("image/");
  if (!url) return null;
  return isImage ? (
    <Picture src={url} alt={clip.prompt ?? clip.name} className="size-full object-contain" />
  ) : (
    <video
      src={url}
      poster={clip.posterUrl}
      className="size-full bg-black object-contain"
      controls
      autoPlay
      muted
      loop
      playsInline
    />
  );
}

function Status({ job, onCancel }: { job: Job; onCancel(): void }) {
  const active = isActive(job);
  const elapsed = useElapsed(active);
  if (job.phase === "failed") {
    return (
      <div className="flex max-w-sm flex-col items-center gap-2 px-6 text-center">
        <p className="text-sm font-medium text-danger">It did not work</p>
        <p className="text-[13px] break-words text-muted">{job.error}</p>
      </div>
    );
  }
  if (active) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="spinner size-5 text-muted" />
        <p className="text-sm">{PHASE_TEXT[job.phase]}</p>
        <p className="font-mono text-xs text-faint tabular-nums">{formatDuration(elapsed)}</p>
        <button type="button" className={button("ghost", "sm")} onClick={onCancel}>
          Stop waiting
        </button>
      </div>
    );
  }
  return <p className="text-sm text-faint">Your result appears here</p>;
}

export function Preview({ job, aspect, onCancel }: { job: Job; aspect: string; onCancel(): void }) {
  const [w = 16, h = 9] = aspect.split(":").map(Number);
  const ratio = w && h ? w / h : 16 / 9;
  const done = job.phase === "done" ? job.clip : null;
  return (
    <div className="flex flex-col gap-4">
      <div
        className={`media-frame relative flex items-center justify-center overflow-hidden rounded-3xl bg-surface ${ratio >= 1 ? "w-full" : "mx-auto h-[min(70dvh,560px)]"}`}
        style={{ aspectRatio: ratio }}
      >
        {done ? <Result clip={done} /> : <Status job={job} onCancel={onCancel} />}
      </div>
      {done && (
        <div className="flex flex-wrap items-center gap-3">
          {done.blob.type.startsWith("video/") && (
            <Link href={`/edit?clip=${done.id}`} className={button("primary")}>
              Edit in FilmCraft
            </Link>
          )}
          <Link href="/library" className={button("secondary")}>
            Open library
          </Link>
          <p className="text-xs text-muted tabular-nums">
            {done.model}
            {done.durationS > 0 && ` · ${formatDuration(done.durationS)}`} · {done.width}×{done.height} ·{" "}
            {formatSize(done.blob.size)}
          </p>
        </div>
      )}
    </div>
  );
}
