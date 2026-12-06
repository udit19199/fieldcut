"use client";

import { useEffect, useState } from "react";
import type { Preview } from "@/lib/session";
import { Picture } from "../picture";
import { Segmented } from "../segmented";

const BOX = "media-frame relative aspect-video w-full overflow-hidden rounded-xl bg-black";

export function PhonePreview({ originalUrl, preview }: { originalUrl: string; preview: Preview | null }) {
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    if (preview) setShowOriginal(false);
  }, [preview]);

  const edited = preview !== null && !showOriginal;

  return (
    <figure className="flex flex-col gap-1.5 px-3 pt-3 pb-2 lg:hidden">
      {edited ? (
        <div className={BOX}>
          <Picture src={preview.url} alt="A frame of the edited timeline" className="object-contain" />
          <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-1 text-caps font-medium text-white uppercase">
            Edited
          </span>
        </div>
      ) : (
        <video
          src={originalUrl}
          className={`${BOX} object-contain`}
          controls
          muted
          playsInline
          preload="metadata"
        />
      )}
      <div className="flex items-center gap-2">
        {preview && (
          <Segmented
            label="Show"
            value={showOriginal ? "original" : "edited"}
            options={[
              { value: "edited", label: "Edited" },
              { value: "original", label: "Original" },
            ]}
            onChange={(next) => setShowOriginal(next === "original")}
          />
        )}
        <figcaption className="min-w-0 text-meta text-faint tnum">
          {edited
            ? `The edited timeline at ${preview.seconds.toFixed(1)} s. Wider screens show the full editor.`
            : preview
              ? "The original clip, before your edits."
              : "The original clip. The timeline shows on wider screens."}
        </figcaption>
      </div>
    </figure>
  );
}
