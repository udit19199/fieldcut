"use client";

import { MODELS } from "@/lib/models";
import { formatPrice } from "../format";
import { Feed } from "../media/feed";
import { useStore } from "../store";
import { Dock } from "./dock";
import { settings } from "./settings";
import { isActive, jobs } from "./use-generation";

function cheapest(key: "pricePerImage" | "pricePerSecond"): number {
  return Math.min(...MODELS.map((model) => model[key] ?? Number.POSITIVE_INFINITY));
}

const STARTERS = [
  "A red car on an empty mountain highway at golden hour, slow dolly in",
  "Close-up of a perfume bottle on wet black stone, soft rim light, rack focus",
  "A night food stall in the rain, steam rising, handheld",
  "A vintage car parked by the sea at dawn, crane shot rising up and away",
];

function Empty() {
  return (
    <div className="flex min-h-[calc(100dvh-280px)] flex-col items-center justify-center gap-6 py-12 text-center">
      <div className="flex flex-col gap-2">
        <h2 className="text-h1">Describe a shot</h2>
        <p className="mx-auto max-w-[46ch] text-muted">
          Pick a model and length below, then generate. Every result is saved to your library and opens in the
          editor.
        </p>
      </div>
      <ul className="flex max-w-[720px] flex-wrap justify-center gap-2">
        {STARTERS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => {
                settings.set((value) => ({ ...value, prompt: text, presetId: null }));
                document.getElementById("prompt")?.focus();
              }}
              className="press rounded-full bg-raised px-3.5 py-2 text-label text-muted shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover hover:text-text"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-meta text-faint tnum">
        {MODELS.length} models · from {formatPrice(cheapest("pricePerImage"))} an image or{" "}
        {formatPrice(cheapest("pricePerSecond"))} a second · billed by fal.ai to your key
      </p>
    </div>
  );
}

export function Studio() {
  const all = useStore(jobs);
  const active = all.filter(isActive).length;
  const failed = all.length - active;
  return (
    <div className="px-4 pt-5 pb-56 md:px-6 md:pt-6">
      <header className="mb-5 flex items-baseline gap-3">
        <h1 className="text-h1">Create</h1>
        {active > 0 && <span className="text-muted tnum">{active} in progress</span>}
        {failed > 0 && <span className="text-danger tnum">{failed} failed</span>}
      </header>
      <Feed keep={(clip) => clip.source === "generated"} skeletons={8} empty={<Empty />} />
      <Dock />
    </div>
  );
}
