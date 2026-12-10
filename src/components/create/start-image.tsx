"use client";

import { useState } from "react";

import { DropBox, Files, PickFiles } from "@/components/ui/drop-zone";
import { IconX } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";
import { Picture } from "@/components/ui/picture";
import type { Clip } from "@/lib/contract";
import { clipFromFile, saveClip } from "@/lib/library";

import { useLibrary } from "../media/feed";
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
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
    }
  }

  return (
    <>
      {image ? (
        <span className={`${chip(true)} pr-1`}>
          <span className="relative size-5 overflow-hidden rounded-sm">
            {image.posterUrl && (
              <Picture src={image.posterUrl} alt="" sizes="20px" className="object-cover" />
            )}
          </span>
          <span className="max-w-24 truncate">{image.name}</span>
          <button
            type="button"
            aria-label="Remove the start image"
            onClick={() => {
              onChange(null);
            }}
            className="travel text-muted hover:text-text flex size-6 items-center justify-center rounded-sm"
          >
            <IconX />
          </button>
        </span>
      ) : (
        <button
          type="button"
          className={chip(false)}
          onClick={() => {
            setOpen(true);
          }}
        >
          Start image
        </button>
      )}
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        label="Choose a start image"
      >
        <Files
          accept="image/*"
          onFiles={upload}
          className="float flex w-[min(92vw,600px)] flex-col gap-4 rounded-lg p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              className={button("ghost", "sm")}
              onClick={() => {
                setOpen(false);
              }}
            >
              Close
            </button>
            <PickFiles className={button("primary", "sm")}>Upload an image</PickFiles>
          </div>
          {choices.length === 0 ? (
            <DropBox
              label="Choose an image"
              className="border-line text-meta text-muted hover:border-line-strong data-dragging:border-line-strong data-dragging:bg-raised flex min-h-40 flex-col items-center justify-center gap-2 rounded-md border border-dashed text-center"
            >
              Drop an image here
            </DropBox>
          ) : (
            <ul className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {choices.map((clip) => (
                <li key={clip.id}>
                  <button
                    type="button"
                    className="press media-frame bg-raised hover:border-line-strong relative block aspect-square w-full overflow-hidden rounded-md"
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
          {error && <p className="text-meta text-danger">{error}</p>}
        </Files>
      </Modal>
    </>
  );
}
