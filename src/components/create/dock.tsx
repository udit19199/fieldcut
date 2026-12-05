"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { GalleryItem } from "@/lib/contract";
import { MODELS } from "@/lib/models";
import { Composer } from "./composer";
import { restoreSettings, settings } from "./settings";

export function Dock({ onSubmitted }: { onSubmitted?(): void }) {
  const params = useSearchParams();
  const from = params.get("from");

  useEffect(() => {
    restoreSettings(params);
  }, [params]);

  useEffect(() => {
    if (!from) return;
    fetch("/samples/gallery.json")
      .then((response) => response.json() as Promise<GalleryItem[]>)
      .then((items) => {
        const item = items.find((candidate) => candidate.id === from);
        if (!item) return;
        const match = MODELS.find(
          (candidate) => candidate.id === item.model || candidate.label === item.model,
        );
        settings.set((value) => ({
          ...value,
          prompt: item.prompt,
          aspect: item.aspect,
          durationS: item.durationS,
          presetId: null,
          modelId: match?.id ?? value.modelId,
        }));
      });
  }, [from]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 bg-linear-to-t from-bg from-30% to-transparent px-3 pt-12 pb-3 md:bottom-0 md:left-(--rail) md:px-6 md:pb-5">
      <div className="pointer-events-auto mx-auto max-w-[760px]">
        <Composer onSubmitted={onSubmitted} />
      </div>
    </div>
  );
}
