"use client";

import { useEffect, useState } from "react";
import type { Clip } from "@/lib/contract";
import { clipFromFile, listClips, removeClip, saveClip } from "@/lib/library";
import { DropZone } from "../drop-zone";
import { IconUpload } from "../icons";
import { Modal } from "../modal";
import { Picture } from "../picture";
import { button } from "../ui";
import { useObjectUrl } from "../use-object-url";
import { ClipCard } from "./clip-card";

function ImageView({ clip, onClose }: { clip: Clip | null; onClose(): void }) {
  const url = useObjectUrl(clip?.blob ?? null);
  return (
    <Modal open={clip !== null} onClose={onClose} label={clip?.name ?? "Image"}>
      {url && (
        <Picture
          src={url}
          alt={clip?.prompt ?? clip?.name ?? ""}
          className="max-h-[88dvh] max-w-[92vw] rounded-2xl"
        />
      )}
    </Modal>
  );
}

export function LibraryView() {
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Clip | null>(null);

  useEffect(() => {
    listClips().then(setClips);
  }, []);

  async function upload(files: File[]) {
    for (const file of files) {
      if (!file.type.startsWith("video/")) {
        setError(`${file.name} is not a video.`);
        continue;
      }
      try {
        const clip = await clipFromFile(file, "upload");
        await saveClip(clip);
        setError(null);
        setClips((current) => [clip, ...(current ?? [])]);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    }
  }

  async function remove(id: string) {
    await removeClip(id);
    setClips((current) => current?.filter((clip) => clip.id !== id) ?? null);
  }

  return (
    <div className="mx-auto max-w-[1680px] px-4 py-6 md:px-8 md:py-10">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">Library</h1>
          {clips && clips.length > 0 && (
            <span className="text-sm text-muted tabular-nums">{clips.length}</span>
          )}
        </div>
        <DropZone accept="video/*" onFiles={upload} className={button("primary")}>
          <IconUpload size={18} />
          Upload video
        </DropZone>
      </div>
      {error && <p className="mb-6 text-sm text-danger">{error}</p>}
      {clips && clips.length === 0 && (
        <DropZone
          accept="video/*"
          onFiles={upload}
          className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line-strong text-center"
          overClassName="border-accent bg-accent/10"
        >
          <span className="text-faint">
            <IconUpload size={28} />
          </span>
          <span className="text-base font-medium">Drop a video here</span>
          <span className="text-sm text-muted">Clips you generate are saved here too.</span>
        </DropZone>
      )}
      {clips && clips.length > 0 && (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {clips.map((clip) => (
            <li key={clip.id}>
              <ClipCard clip={clip} onView={setViewing} onRemove={remove} />
            </li>
          ))}
        </ul>
      )}
      <ImageView clip={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
