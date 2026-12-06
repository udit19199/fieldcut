"use client";

import { useState } from "react";
import type { Clip } from "@/lib/contract";
import { PendingTile } from "../create/preview";
import { deleteClip, finished, type Job } from "../create/use-generation";
import { ClipCard } from "../library/clip-card";
import { Modal } from "../modal";
import { FullPicture } from "../picture";
import { CardGrid } from "./card-grid-parts";
import { useNow } from "./feed";

type Viewing = { clip: Clip; url: string };

function ImageView({ viewing, onClose }: { viewing: Viewing | null; onClose(): void }) {
  return (
    <Modal open={viewing !== null} onClose={onClose} label={viewing?.clip.name ?? "Image"}>
      {viewing && (
        <FullPicture
          src={viewing.url}
          alt={viewing.clip.prompt ?? viewing.clip.name}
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
  const [viewing, setViewing] = useState<Viewing | null>(null);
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
              onView={(next) => setViewing({ clip: next, url: URL.createObjectURL(next.blob) })}
              onRemove={deleteClip}
            />
          </li>
        ))}
      </CardGrid>
      <ImageView
        viewing={viewing}
        onClose={() => {
          if (viewing) URL.revokeObjectURL(viewing.url);
          setViewing(null);
        }}
      />
    </>
  );
}
