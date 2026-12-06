"use client";

import Link from "next/link";
import { useState } from "react";
import { clipFromFile, saveClip } from "@/lib/library";
import { addClip } from "../create/use-generation";
import { DropBox, Files, PageDrop, PickFiles } from "../drop-zone";
import { IconUpload } from "../icons";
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
        className="pointer-events-none fixed inset-0 z-50 hidden bg-accent/[0.04] shadow-[inset_0_0_0_2px_var(--color-accent)] data-dragging:block md:left-(--rail)"
      />
      <header className="mb-5 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-h1">Library</h1>
          <span className="text-muted tnum">{clips && clips.length > 0 ? clips.length : ""}</span>
        </div>
        <PickFiles className={button("primary", "sm")}>
          {uploading > 0 ? <span className="spinner size-3.5" /> : <IconUpload size={16} />}
          Upload
        </PickFiles>
      </header>
      <p aria-live="polite" className={`mb-4 text-danger ${error ? "" : "sr-only"}`}>
        {error}
      </p>
      <Feed
        skeletons={8}
        empty={
          <DropBox
            label="Choose a video or an image"
            className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong px-6 text-center group-data-dragging/files:border-accent group-data-dragging/files:bg-accent/10"
          >
            <span className="text-faint">
              <IconUpload size={24} />
            </span>
            <span className="text-h2 pointer-coarse:hidden">Drop a video here</span>
            <span className="hidden text-h2 pointer-coarse:inline">No clips yet</span>
            <span className="max-w-[44ch] text-muted">
              Videos and images stay in this browser. Shots you generate are saved here too.
            </span>
            <span className="mt-2 flex gap-2">
              <span className={button("secondary", "sm")}>Choose a file</span>
              <Link href="/edit?sample=car-fragrance" className={`${button("ghost", "sm")} relative`}>
                Try the sample advert
              </Link>
            </span>
          </DropBox>
        }
      />
    </Files>
  );
}
