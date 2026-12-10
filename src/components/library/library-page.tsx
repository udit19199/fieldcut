"use client";

import { useState } from "react";

import { IntentLink } from "@/components/shell/intent-link";
import { DropBox, Files, PageDrop, PickFiles } from "@/components/ui/drop-zone";
import { Picture } from "@/components/ui/picture";
import { clipFromFile, saveClip } from "@/lib/library";

import { addClip } from "../create/use-generation";
import { Feed, useLibrary } from "../media/feed";
import { button, FRAME, tag } from "../ui";

export default function LibraryPage() {
  const clips = useLibrary();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);

  async function upload(files: File[]) {
    for (const file of files) {
      if (!file.type.startsWith("video/") && !file.type.startsWith("image/")) {
        setError(`${file.name} is not a video or an image.`);
        continue;
      }
      setUploading((count) => count + 1);
      try {
        const clip = await clipFromFile(file, "upload");
        await saveClip(clip);
        setError(null);
        addClip(clip);
      } catch (error_) {
        setError(error_ instanceof Error ? error_.message : String(error_));
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }

  return (
    <Files
      accept="video/*,image/*"
      onFiles={upload}
      className="group/files mx-auto block min-h-[calc(100dvh-var(--nav))] w-full max-w-[1280px] px-4 pt-5 pb-16 md:px-6 md:pt-6"
    >
      <PageDrop
        target="document"
        aria-hidden="true"
        className="border-line-strong bg-bg/60 pointer-events-none fixed inset-0 z-50 hidden border-2 border-dashed data-dragging:block"
      />
      <header className="mb-6 flex h-10 items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-h1">Library</h1>
          <span className="text-meta text-muted">{clips && clips.length > 0 ? clips.length : ""}</span>
        </div>
        {clips && clips.length > 0 && (
          <PickFiles className={button("primary", "sm")}>
            {uploading > 0 && <span className="spinner size-3.5" />}
            Upload
          </PickFiles>
        )}
      </header>
      <p aria-live="polite" className={`text-meta text-danger mb-4 ${error ? "" : "sr-only"}`}>
        {error}
      </p>
      <Feed
        skeletons={8}
        firstPaint
        empty={
          <DropBox
            label="Choose a video or an image"
            className="card hover:border-line-strong group-data-dragging/files:border-line-strong group-data-dragging/files:bg-raised flex min-h-[min(560px,calc(100dvh-var(--nav)-180px))] flex-col items-center justify-center gap-5 rounded-lg px-6 text-center"
          >
            <IntentLink href="/edit?sample=car-fragrance" className={`${FRAME} press-soft max-w-80`}>
              <Picture src="/samples/car-fragrance.jpg" alt="" sizes="320px" eager className="object-cover" />
              <span className={`absolute bottom-2 left-2 ${tag()}`}>Try the sample advert</span>
            </IntentLink>
            <span className="text-meta text-muted pointer-coarse:hidden">Drop a video here</span>
            <span className="text-meta text-muted hidden pointer-coarse:inline">No clips yet</span>
            <span className={button("primary", "sm")}>Choose a file</span>
          </DropBox>
        }
      />
    </Files>
  );
}
