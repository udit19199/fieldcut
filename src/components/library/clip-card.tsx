"use client";

import { useState } from "react";

import { IntentLink } from "@/components/shell/intent-link";
import { IconTrash } from "@/components/ui/icons";
import type { Clip } from "@/lib/contract";
import { formatDuration } from "@/lib/format";

import { CardGridItem } from "../media/card-grid-parts";
import { ScrubMedia } from "../media/scrub-media";
import { FRAME, tag } from "../ui";

export function ClipCard({
  clip,
  fresh,
  onView,
  onRemove,
}: {
  clip: Clip;
  fresh: boolean;
  onView(clip: Clip): void;
  onRemove(id: string): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const isImage = clip.blob.type.startsWith("image/");
  const title = clip.prompt ?? clip.name;

  return (
    <article className={`group flex flex-col gap-3 ${fresh ? "fade-in" : ""}`}>
      <div className={`press-soft ${FRAME} group-hover:border-line-strong`}>
        <ScrubMedia poster={clip.posterUrl} source={clip.blob} sizes="(max-width: 768px) 100vw, 320px">
          {isImage ? (
            <CardGridItem
              value={`${clip.id}:open`}
              type="button"
              className="absolute inset-0 cursor-zoom-in rounded-md outline-offset-[-2px]"
              onClick={() => {
                onView(clip);
              }}
            >
              <span className="sr-only">View {clip.name}</span>
            </CardGridItem>
          ) : (
            <CardGridItem
              value={`${clip.id}:open`}
              render={<IntentLink href={`/edit?clip=${clip.id}`} />}
              className="absolute inset-0 rounded-md outline-offset-[-2px]"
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
          <h3 className="text-meta truncate" title={title}>
            {title}
          </h3>
        </div>
        <CardGridItem
          value={`${clip.id}:remove`}
          type="button"
          aria-label={confirming ? `Confirm removing ${clip.name}` : `Remove ${clip.name}`}
          className={`press hit text-meta flex h-7 shrink-0 items-center justify-center rounded-md border ${confirming ? "border-danger/40 bg-danger/10 text-danger px-2" : "text-muted hover:border-line hover:text-text w-7 border-transparent"}`}
          onBlur={() => {
            setConfirming(false);
          }}
          onClick={() => {
            confirming ? onRemove(clip.id) : setConfirming(true);
          }}
        >
          {confirming ? "Remove" : <IconTrash />}
        </CardGridItem>
      </div>
    </article>
  );
}
