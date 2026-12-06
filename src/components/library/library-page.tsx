"use client";

import { useState } from "react";
import { clipFromFile, saveClip } from "@/lib/library";
import { addClip } from "../create/use-generation";
import { DropBox, Files, PageDrop, PickFiles } from "../drop-zone";
import { IconUpload } from "../icons";
import { IntentLink } from "../intent-link";
import { Feed, useLibrary } from "../media/feed";
import { button } from "../ui";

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
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure));
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }

  return (
    <Files
      accept="video/*,image/*"
      onFiles={upload}
      className="group/files block min-h-[calc(100dvh-60px)] px-4 pt-5 pb-16 md:min-h-dvh md:px-6 md:pt-6"
    >
      <PageDrop
        target="document"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 hidden border-2 border-dashed border-line-strong bg-bg/60 data-dragging:block md:left-(--rail)"
      />
      <header className="mb-6 flex h-10 items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-h1">Library</h1>
          <span className="text-meta text-muted">{clips && clips.length > 0 ? clips.length : ""}</span>
        </div>
        {clips && clips.length > 0 && (
          <PickFiles className={button("primary", "sm")}>
            {uploading > 0 ? <span className="spinner size-3.5" /> : <IconUpload />}
            Upload
          </PickFiles>
        )}
      </header>
      <p aria-live="polite" className={`mb-4 text-meta text-danger ${error ? "" : "sr-only"}`}>
        {error}
      </p>
      <Feed
        skeletons={8}
        empty={
          <DropBox
            label="Choose a video or an image"
            className="card flex min-h-[320px] flex-col items-center justify-center gap-5 rounded-lg px-6 text-center hover:border-line-strong group-data-dragging/files:border-line-strong group-data-dragging/files:bg-raised"
          >
            <span className="text-h2 pointer-coarse:hidden">Drop a video here</span>
            <span className="hidden text-h2 pointer-coarse:inline">No clips yet</span>
            <span className="flex flex-col items-center gap-2 sm:flex-row">
              <span className={button("primary", "sm")}>
                <IconUpload />
                Choose a file
              </span>
              <IntentLink href="/edit?sample=car-fragrance" className={`${button("ghost", "sm")} relative`}>
                Try the sample advert
              </IntentLink>
            </span>
          </DropBox>
        }
      />
    </Files>
  );
}
