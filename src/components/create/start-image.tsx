"use client";

import { useState } from "react";
import type { Clip } from "@/lib/contract";
import { clipFromFile, listClips, saveClip } from "@/lib/library";
import { DropZone } from "../drop-zone";
import { Modal } from "../modal";
import { Picture } from "../picture";
import { button } from "../ui";
import { Field } from "./chip-group";

export function StartImage({ image, onChange }: { image: Clip | null; onChange(image: Clip | null): void }) {
  const [picking, setPicking] = useState(false);
  const [choices, setChoices] = useState<Clip[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    const clips = await listClips();
    setChoices(clips.filter((clip) => clip.blob.type.startsWith("image/")));
    setPicking(true);
  }

  async function upload(files: File[]) {
    const file = files.find((candidate) => candidate.type.startsWith("image/"));
    if (!file) {
      setError("Choose an image file.");
      return;
    }
    try {
      const clip = await clipFromFile(file, "upload");
      await saveClip(clip);
      setError(null);
      onChange(clip);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  return (
    <Field title="Start image">
      {image ? (
        <div className="flex items-center gap-3">
          {image.posterUrl && (
            <Picture
              src={image.posterUrl}
              alt=""
              className="media-frame size-16 rounded-lg bg-surface object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{image.name}</p>
            <p className="text-xs text-muted tabular-nums">
              {image.width}×{image.height}
            </p>
          </div>
          <button type="button" className={button("ghost", "sm")} onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button("secondary", "sm")} onClick={open}>
            Choose from library
          </button>
          <DropZone
            accept="image/*"
            onFiles={upload}
            className={button("secondary", "sm")}
            overClassName="bg-hover"
          >
            Upload an image
          </DropZone>
        </div>
      )}
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <Modal open={picking} onClose={() => setPicking(false)} label="Choose a start image">
        <div className="card w-[min(92vw,640px)] rounded-3xl p-5">
          <h2 className="mb-4 text-base font-semibold">Library images</h2>
          {choices.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              No images yet. Upload one, or make one in Image mode.
            </p>
          ) : (
            <ul className="grid max-h-[60dvh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-4">
              {choices.map((clip) => (
                <li key={clip.id}>
                  <button
                    type="button"
                    className="press media-frame block aspect-square w-full overflow-hidden rounded-xl bg-raised"
                    onClick={() => {
                      onChange(clip);
                      setPicking(false);
                    }}
                  >
                    {clip.posterUrl && (
                      <Picture src={clip.posterUrl} alt={clip.name} className="size-full object-cover" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </Field>
  );
}
