"use client";

import { useState } from "react";
import type { Clip } from "@/lib/contract";
import { PendingTile } from "../create/preview";
import { deleteClip, finished, type Job } from "../create/use-generation";
import { ClipCard } from "../library/clip-card";
import { Modal } from "../modal";
import { FullPicture } from "../picture";
import { useObjectUrl } from "../use-object-url";
import { CardGrid } from "./card-grid-parts";
import { useNow } from "./feed";

function ImageView({ clip, onClose }: { clip: Clip | null; onClose(): void }) {
  const url = useObjectUrl(clip?.blob ?? null);
  return (
    <Modal open={clip !== null} onClose={onClose} label={clip?.name ?? "Image"}>
      {url && (
        <FullPicture
          src={url}
          alt={clip?.prompt ?? clip?.name ?? ""}
          className="h-auto max-h-[88dvh] w-auto max-w-[92vw] rounded-lg border border-line"
        />
      )}
    </Modal>
  );
}

export default function FeedList({
  pending,
  clips,
  label,
  className,
}: {
  pending: Job[];
  clips: Clip[];
  label: string;
  className: string;
}) {
  const now = useNow();
  const [viewing, setViewing] = useState<Clip | null>(null);
  return (
    <>
      <CardGrid aria-label={label} className={className}>
        {pending.map((job) => (
          <li key={job.id}>
            <PendingTile job={job} />
          </li>
        ))}
        {clips.map((clip) => (
          <li key={clip.id}>
            <ClipCard
              clip={clip}
              now={now}
              fresh={finished.has(clip.id)}
              onView={setViewing}
              onRemove={deleteClip}
            />
          </li>
        ))}
      </CardGrid>
      <ImageView clip={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
