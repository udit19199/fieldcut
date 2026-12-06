"use client";

import { useState } from "react";
import type { Clip } from "@/lib/contract";
import { clipFromFile, saveClip } from "@/lib/library";
import { DropBox, Files, PickFiles } from "../drop-zone";
import { IconPaperclip, IconUpload, IconX } from "../icons";
import { useLibrary } from "../media/feed";
import { Modal } from "../modal";
import { Picture } from "../picture";
import { button, chip } from "../ui";
import { addClip } from "./use-generation";

export function StartImage({
  image,
  onChange,
  open,
  setOpen,
}: {
  image: Clip | null;
  onChange(image: Clip | null): void;
  open: boolean;
  setOpen(open: boolean): void;
}) {
  const clips = useLibrary();
  const [error, setError] = useState<string | null>(null);
  const choices = (clips ?? []).filter((clip) => clip.blob.type.startsWith("image/"));

  async function upload(files: File[]) {
    const file = files.find((candidate) => candidate.type.startsWith("image/"));
    if (!file) {
      setError("Choose an image file.");
      return;
    }
    try {
      const clip = await clipFromFile(file, "upload");
      await saveClip(clip);
      addClip(clip);
      setError(null);
      onChange(clip);
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  return (
    <>
      {image ? (
        <span className={`${chip(true)} pr-1`}>
          <span className="relative size-5 overflow-hidden rounded-[4px]">
            {image.posterUrl && (
              <Picture src={image.posterUrl} alt="" sizes="20px" className="object-cover" />
            )}
          </span>
          <span className="max-w-24 truncate">{image.name}</span>
          <button
            type="button"
            aria-label="Remove the start image"
            onClick={() => onChange(null)}
            className="press flex size-6 items-center justify-center rounded-md text-faint hover:text-text"
          >
            <IconX size={14} />
          </button>
        </span>
      ) : (
        <button type="button" className={chip(false)} onClick={() => setOpen(true)}>
          <IconPaperclip size={16} />
          Start image
        </button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} label="Choose a start image">
        <Files
          accept="image/*"
          onFiles={upload}
          className="float flex w-[min(92vw,600px)] flex-col gap-4 rounded-2xl p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-h2">Start image</h2>
            <PickFiles className={button("primary", "sm")}>
              <IconUpload size={16} />
              Upload an image
            </PickFiles>
          </div>
          <p className="text-muted">Image to video models animate from this frame.</p>
          {choices.length === 0 ? (
            <DropBox
              label="Choose an image"
              className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-center text-muted data-dragging:border-accent data-dragging:bg-accent/10"
            >
              <IconUpload size={24} />
              Drop an image here, or make one with FLUX 2
            </DropBox>
          ) : (
            <ul className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {choices.map((clip) => (
                <li key={clip.id}>
                  <button
                    type="button"
                    className="press media-frame relative block aspect-square w-full overflow-hidden rounded-lg bg-raised"
                    onClick={() => {
                      onChange(clip);
                      setOpen(false);
                    }}
                  >
                    {clip.posterUrl && (
                      <Picture src={clip.posterUrl} alt={clip.name} sizes="150px" className="object-cover" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && <p className="text-danger">{error}</p>}
        </Files>
      </Modal>
    </>
  );
}
