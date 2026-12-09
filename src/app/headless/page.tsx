"use client";

import { startStudio } from "@/lib/studio-host";

const FRAME_SRC = "/filmcraft/index.html?empty&fresh&norecover&nowebcodecs&host=parent";

export default function HeadlessPage() {
  return (
    <iframe
      ref={(frame) => {
        if (frame) {
          startStudio(frame);
        }
      }}
      src={FRAME_SRC}
      title="FilmCraft"
      className="fixed inset-0 h-full w-full border-0"
    />
  );
}
