"use client";

import { useState } from "react";

import { Picture } from "@/components/ui/picture";
import { Segmented } from "@/components/ui/segmented";
import type { Preview } from "@/lib/session";

const BOX = "media-frame relative aspect-video w-full overflow-hidden rounded-lg bg-black";

export function PhonePreview({ originalUrl, preview }: { originalUrl: string; preview: Preview | null }) {
  const [showOriginal, setShowOriginal] = useState(false);

  const edited = preview !== null && !showOriginal;

  return (
    <figure className="flex flex-col gap-2 px-3 pt-3 pb-3 lg:hidden">
      {edited ? (
        <div className={BOX}>
          <Picture src={preview.url} alt="A frame of the edited timeline" className="object-contain" />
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
      {preview && (
        <div className="flex items-center gap-2">
          <Segmented
            label="Show"
            value={showOriginal ? "original" : "edited"}
            options={[
              { value: "edited", label: "Edited" },
              { value: "original", label: "Original" },
            ]}
            onChange={(next) => {
              setShowOriginal(next === "original");
            }}
          />
        </div>
      )}
    </figure>
  );
}
