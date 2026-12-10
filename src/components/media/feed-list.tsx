"use client";

import type { CSSProperties } from "react";
import { useState } from "react";

import { Modal } from "@/components/ui/modal";
import { FullPicture } from "@/components/ui/picture";
import type { Clip } from "@/lib/contract";

import { PendingTile } from "../create/preview";
import type { Job } from "../create/use-generation";
import { deleteClip, finished } from "../create/use-generation";
import { ClipCard } from "../library/clip-card";
import { CardGrid } from "./card-grid-parts";

const stagger = (index: number) => ({ "--i": Math.min(index, 2) }) as CSSProperties;

interface Viewing {
  clip: Clip;
  url: string;
}

function ImageView({ viewing, onClose }: { viewing: Viewing | null; onClose(): void }) {
  return (
    <Modal open={viewing !== null} onClose={onClose} label={viewing?.clip.name ?? "Image"}>
      {viewing && (
        <FullPicture
          src={viewing.url}
          alt={viewing.clip.prompt ?? viewing.clip.name}
          className="border-line h-auto max-h-[88dvh] w-auto max-w-[92vw] rounded-lg border"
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
  firstPaint,
}: {
  pending: Job[];
  clips: Clip[];
  label: string;
  className: string;
  firstPaint: boolean;
}) {
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const fresh = clips.filter((clip) => finished.has(clip.id));
  return (
    <>
      <CardGrid aria-label={label} className={className}>
        {pending.map((job, index) => (
          <li key={job.id} style={stagger(index)}>
            <PendingTile job={job} />
          </li>
        ))}
        {clips.map((clip, index) => (
          <li
            key={clip.id}
            style={firstPaint ? ({ "--i": index } as CSSProperties) : stagger(fresh.indexOf(clip))}
          >
            <ClipCard
              clip={clip}
              entrance={firstPaint ? (index < 6 ? "first-paint" : "") : fresh.includes(clip) ? "take" : ""}
              onView={(next) => {
                setViewing({ clip: next, url: URL.createObjectURL(next.blob) });
              }}
              onRemove={deleteClip}
            />
          </li>
        ))}
      </CardGrid>
      <ImageView
        viewing={viewing}
        onClose={() => {
          if (viewing) {
            URL.revokeObjectURL(viewing.url);
          }
          setViewing(null);
        }}
      />
    </>
  );
}
