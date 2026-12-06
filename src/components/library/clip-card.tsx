"use client";

import Link from "next/link";
import { useState } from "react";
import type { Clip, ClipSource } from "@/lib/contract";
import { formatDuration, timeAgo } from "../format";
import { IconScissors, IconTrash } from "../icons";
import { CardGridItem } from "../media/card-grid-parts";
import { ScrubMedia } from "../media/scrub-media";
import { FRAME } from "../ui";

const SOURCE_LABELS: Record<ClipSource, string> = {
  upload: "Uploaded",
  generated: "Generated",
  sample: "Sample",
};

export function ClipCard({
  clip,
  now,
  fresh,
  onView,
  onRemove,
}: {
  clip: Clip;
  now: number;
  fresh: boolean;
  onView(clip: Clip): void;
  onRemove(id: string): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const isImage = clip.blob.type.startsWith("image/");
  const title = clip.prompt ?? clip.name;
  const meta = [SOURCE_LABELS[clip.source], clip.model, timeAgo(clip.createdAt, now)]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className={`group flex flex-col gap-2.5 ${fresh ? "fade-in" : ""}`}>
      <div className={`press-soft ${FRAME}`}>
        <ScrubMedia
          poster={clip.posterUrl}
          source={() => URL.createObjectURL(clip.blob)}
          sizes="(max-width: 768px) 100vw, 320px"
        >
          {isImage ? (
            <CardGridItem
              value={`${clip.id}:open`}
              type="button"
              className="absolute inset-0 cursor-zoom-in rounded-xl outline-offset-[-2px]"
              onClick={() => onView(clip)}
            >
              <span className="sr-only">View {clip.name}</span>
            </CardGridItem>
          ) : (
            <CardGridItem
              value={`${clip.id}:open`}
              render={<Link href={`/edit?clip=${clip.id}`} />}
              className="absolute inset-0 rounded-xl outline-offset-[-2px]"
            >
              <span className="sr-only">Open {clip.name} in the editor</span>
            </CardGridItem>
          )}
          {!isImage && (
            <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-white tnum">
              {formatDuration(clip.durationS)}
            </span>
          )}
          {!isImage && (
            <span className="pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-1 text-meta font-medium text-white opacity-0 backdrop-blur-sm transition-opacity duration-(--duration-exit) group-hover:opacity-100">
              <IconScissors size={14} />
              Open in editor
            </span>
          )}
        </ScrubMedia>
      </div>
      <div className="flex items-start gap-2 px-0.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-label font-medium" title={title}>
            {title}
          </h3>
          <p className="truncate text-meta text-faint tnum">{meta}</p>
        </div>
        <CardGridItem
          value={`${clip.id}:remove`}
          type="button"
          aria-label={confirming ? `Confirm removing ${clip.name}` : `Remove ${clip.name}`}
          className={`press hit flex h-7 shrink-0 items-center justify-center rounded-md text-meta font-medium ${confirming ? "bg-danger/15 px-2 text-danger" : "w-7 text-faint hover:bg-hover hover:text-text"}`}
          onBlur={() => setConfirming(false)}
          onClick={() => (confirming ? onRemove(clip.id) : setConfirming(true))}
        >
          {confirming ? "Remove" : <IconTrash size={16} />}
        </CardGridItem>
      </div>
    </article>
  );
}
