"use client";

import Link from "next/link";
import { useState } from "react";
import type { Clip, ClipSource } from "@/lib/contract";
import { formatDuration, formatSize } from "../format";
import { IconTrash } from "../icons";
import { Picture } from "../picture";
import { button } from "../ui";

const SOURCE_LABELS: Record<ClipSource, string> = {
  upload: "Uploaded",
  generated: "Generated",
  sample: "Sample",
};

export function ClipCard({
  clip,
  onView,
  onRemove,
}: {
  clip: Clip;
  onView(clip: Clip): void;
  onRemove(id: string): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const isImage = clip.blob.type.startsWith("image/");
  const thumb = (
    <>
      {clip.posterUrl && <Picture src={clip.posterUrl} alt="" className="size-full object-cover" />}
      {!isImage && (
        <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-xs tabular-nums">
          {formatDuration(clip.durationS)}
        </span>
      )}
    </>
  );
  const frame = "media-frame relative block aspect-video w-full overflow-hidden rounded-2xl bg-surface";

  return (
    <article className="flex flex-col gap-3">
      {isImage ? (
        <button type="button" className={`press-soft ${frame}`} onClick={() => onView(clip)}>
          {thumb}
          <span className="sr-only">View {clip.name}</span>
        </button>
      ) : (
        <Link href={`/edit?clip=${clip.id}`} className={`press-soft ${frame}`}>
          {thumb}
          <span className="sr-only">Open {clip.name} in the editor</span>
        </Link>
      )}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium">{clip.name}</h3>
          <p className="truncate text-xs text-muted tabular-nums">
            {SOURCE_LABELS[clip.source]} · {clip.width}×{clip.height} · {formatSize(clip.blob.size)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!isImage && (
            <Link href={`/edit?clip=${clip.id}`} className={button("secondary", "sm")}>
              Edit
            </Link>
          )}
          <button
            type="button"
            aria-label={confirming ? `Confirm removing ${clip.name}` : `Remove ${clip.name}`}
            className={`${button(confirming ? "secondary" : "ghost", "sm")} ${confirming ? "text-danger" : ""}`}
            onBlur={() => setConfirming(false)}
            onClick={() => (confirming ? onRemove(clip.id) : setConfirming(true))}
          >
            {confirming ? "Remove?" : <IconTrash size={18} />}
          </button>
        </div>
      </div>
    </article>
  );
}
