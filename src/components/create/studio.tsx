"use client";

import { useEffect } from "react";

import { IntentLink } from "@/components/shell/intent-link";
import { useHydrated, useStore } from "@/lib/store";

import { Feed } from "../media/feed";
import { useFalKey } from "./composer";
import { Dock } from "./dock";
import { settings, syncUrl } from "./settings";
import { isActive, jobs } from "./use-generation";

const STARTERS = [
  "A red car on an empty mountain highway at golden hour",
  "A perfume bottle on wet black stone, soft rim light",
  "A night food stall in the rain, steam rising",
];

function Empty() {
  const hydrated = useHydrated();
  const falKey = useFalKey();
  const keyless = hydrated && !falKey;
  return (
    <div className="flex min-h-[calc(100dvh-280px)] flex-col items-center justify-center gap-5 py-12 text-center">
      <h2 className="text-h2">Describe a shot</h2>
      <ul className="flex w-full max-w-[560px] flex-col gap-1.5">
        {STARTERS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => {
                settings.set((value) => ({ ...value, prompt: text, presetId: null }));
                document.querySelector<HTMLElement>("#prompt")?.focus();
              }}
              className="press text-meta text-muted hover:bg-hover hover:text-text w-full rounded-md px-3 py-2 text-left"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
      {keyless && (
        <IntentLink
          href="/edit?sample=car-fragrance"
          className="text-meta text-soft decoration-line-strong hover:text-text underline underline-offset-4"
        >
          Edit a sample instead
        </IntentLink>
      )}
    </div>
  );
}

export function Studio() {
  useEffect(syncUrl, []);
  const all = useStore(jobs);
  const active = all.filter(isActive).length;
  const failed = all.length - active;
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-5 pb-60 md:px-6 md:pt-6">
      <header className="mb-5 flex items-baseline gap-3">
        <h1 className="text-h1">Create</h1>
        {active > 0 && (
          <span className="text-meta text-muted flex items-center gap-1.5">
            <span aria-hidden="true" className="bg-accent size-1.5 rounded-full" />
            {active} in progress
          </span>
        )}
        {failed > 0 && <span className="text-meta text-danger">{failed} failed</span>}
      </header>
      <Feed keep={(clip) => clip.source === "generated"} skeletons={8} empty={<Empty />} />
      <Dock />
    </div>
  );
}
