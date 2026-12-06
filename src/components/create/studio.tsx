"use client";

import { IntentLink } from "../intent-link";
import { Feed } from "../media/feed";
import { useHydrated, useStore } from "../store";
import { useFalKey } from "./composer";
import { Dock } from "./dock";
import { settings } from "./settings";
import { isActive, jobs } from "./use-generation";

const STARTERS = [
  "A red car on an empty mountain highway at golden hour, slow dolly in",
  "Close-up of a perfume bottle on wet black stone, soft rim light, rack focus",
  "A night food stall in the rain, steam rising, handheld",
  "A vintage car parked by the sea at dawn, crane shot rising up and away",
];

function Empty() {
  const hydrated = useHydrated();
  const falKey = useFalKey();
  const keyless = hydrated && !falKey;
  return (
    <div className="flex min-h-[calc(100dvh-280px)] flex-col items-center justify-center gap-5 py-12 text-center">
      <h2 className="text-h2">Describe a shot</h2>
      <ul className="flex w-full max-w-[600px] flex-col gap-2">
        {STARTERS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => {
                settings.set((value) => ({ ...value, prompt: text, presetId: null }));
                document.getElementById("prompt")?.focus();
              }}
              className="press w-full rounded-md border border-line bg-surface px-3 py-2 text-left text-meta text-soft hover:border-line-strong hover:bg-raised hover:text-text"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      {keyless && (
        <IntentLink
          href="/edit?sample=car-fragrance"
          className="text-meta text-soft underline decoration-line-strong underline-offset-4 hover:text-text"
        >
          No fal key? Edit a sample clip instead
        </IntentLink>
      )}
    </div>
  );
}

export function Studio() {
  const all = useStore(jobs);
  const active = all.filter(isActive).length;
  const failed = all.length - active;
  return (
    <div className="px-4 pt-5 pb-60 md:px-6 md:pt-6">
      <header className="mb-6 flex items-baseline gap-3">
        <h1 className="text-h1">Create</h1>
        {active > 0 && <span className="text-meta text-muted">{active} in progress</span>}
        {failed > 0 && <span className="text-meta text-danger">{failed} failed</span>}
      </header>
      <Feed keep={(clip) => clip.source === "generated"} skeletons={8} empty={<Empty />} />
      <Dock />
    </div>
  );
}
