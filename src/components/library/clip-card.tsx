"use client";

import { useState } from "react";
import type { Clip, ClipSource } from "@/lib/contract";
import { formatDuration, timeAgo } from "../format";
import { IconTrash } from "../icons";
import { IntentLink } from "../intent-link";
import { CardGridItem } from "../media/card-grid-parts";
import { ScrubMedia } from "../media/scrub-media";
import { FRAME, tag } from "../ui";
import { objectUrl } from "../use-object-url";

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
    <article className={`group flex flex-col gap-3 ${fresh ? "fade-in" : ""}`}>
      <div className={`press-soft ${FRAME} group-hover:border-line-strong`}>
        <ScrubMedia
          poster={clip.posterUrl}
          source={() => objectUrl(clip.blob)}
          sizes="(max-width: 768px) 100vw, 320px"
        >
          {isImage ? (
            <CardGridItem
              value={`${clip.id}:open`}
              type="button"
              className="absolute inset-0 cursor-zoom-in rounded-lg outline-offset-[-2px]"
              onClick={() => onView(clip)}
            >
              <span className="sr-only">View {clip.name}</span>
            </CardGridItem>
          ) : (
            <CardGridItem
              value={`${clip.id}:open`}
              render={<IntentLink href={`/edit?clip=${clip.id}`} />}
              className="absolute inset-0 rounded-lg outline-offset-[-2px]"
            >
              <span className="sr-only">Open {clip.name} in the editor</span>
            </CardGridItem>
          )}
          {!isImage && (
            <span className={`pointer-events-none absolute bottom-2 left-2 ${tag()}`}>
              {formatDuration(clip.durationS)}
            </span>
          )}
        </ScrubMedia>
      </div>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-meta" title={title}>
            {title}
          </h3>
          <p className="truncate text-tag text-muted">{meta}</p>
        </div>
        <CardGridItem
          value={`${clip.id}:remove`}
          type="button"
          aria-label={confirming ? `Confirm removing ${clip.name}` : `Remove ${clip.name}`}
          className={`press hit flex h-7 shrink-0 items-center justify-center rounded-md border text-meta ${confirming ? "border-danger/40 bg-danger/10 px-2 text-danger" : "w-7 border-transparent text-muted hover:border-line hover:text-text"}`}
          onBlur={() => setConfirming(false)}
          onClick={() => (confirming ? onRemove(clip.id) : setConfirming(true))}
        >
          {confirming ? "Remove" : <IconTrash />}
        </CardGridItem>
      </div>
    </article>
  );
}
