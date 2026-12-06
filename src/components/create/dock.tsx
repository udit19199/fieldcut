"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { MODELS } from "@/lib/models";
import { galleryItems } from "../explore/gallery-data";
import { useSubscription } from "../store";
import { Composer } from "./composer";
import { restoreSettings, settings } from "./settings";

function recreate(from: string) {
  galleryItems().then((items) => {
    const item = items.find((candidate) => candidate.id === from);
    if (!item) return;
    const match = MODELS.find((candidate) => candidate.id === item.model || candidate.label === item.model);
    settings.set((value) => ({
      ...value,
      prompt: item.prompt,
      aspect: item.aspect,
      durationS: item.durationS,
      presetId: null,
      modelId: match?.id ?? value.modelId,
    }));
  });
}

export function Dock({ onSubmitted }: { onSubmitted?(): void }) {
  const params = useSearchParams();
  const from = params.get("from");
  useSubscription(
    useCallback(() => {
      restoreSettings(params);
      return () => undefined;
    }, [params]),
  );
  useSubscription(
    useCallback(() => {
      if (from) recreate(from);
      return () => undefined;
    }, [from]),
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 px-3 pb-3 md:bottom-0 md:left-(--rail) md:px-6 md:pb-5">
      <div className="pointer-events-auto mx-auto max-w-[760px]">
        <Composer onSubmitted={onSubmitted} />
      </div>
    </div>
  );
}
