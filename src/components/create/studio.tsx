"use client";

import { IntentLink } from "@/components/shell/intent-link";
import { Led } from "@/components/ui/led";
import { useFalKey } from "@/lib/account-keys";
import { useStore } from "@/lib/store";

import { Feed } from "../media/feed";
import { Dock } from "./dock";
import { settings, syncUrl } from "./settings";
import { isActive, jobs } from "./use-generation";

const STARTERS = [
  "A red car on an empty mountain highway at golden hour",
  "A perfume bottle on wet black stone, soft rim light",
  "A night food stall in the rain, steam rising",
];

function Empty() {
  const keyless = useFalKey() === false;
  return (
    <div className="flex min-h-[calc(100dvh-280px)] flex-col items-center justify-center gap-5 py-12 text-center">
      <ul className="flex w-full max-w-[560px] flex-col gap-1.5">
        {STARTERS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => {
                settings.set((value) => ({ ...value, prompt: text, presetId: null }));
                document.querySelector<HTMLElement>("#prompt")?.focus();
              }}
              className="travel text-meta text-muted hover:bg-hover hover:text-text w-full rounded-md px-3 py-2 text-center"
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

const sync = (node: HTMLDivElement | null) => {
  if (node) {
    syncUrl();
  }
};

export function Studio() {
  const all = useStore(jobs);
  const active = all.filter(isActive).length;
  const failed = all.length - active;
  return (
    <div ref={sync} className="mx-auto w-full max-w-[1120px] px-4 pt-5 pb-60 md:px-6 md:pt-6">
      {active > 0 || failed > 0 ? (
        <header className="mb-5 flex items-baseline gap-3">
          {active > 0 && (
            <Led state="live">
              <span className="tnum">{active}</span> in progress
            </Led>
          )}
          {failed > 0 && (
            <Led state="failed">
              <span className="tnum">{failed}</span> failed
            </Led>
          )}
        </header>
      ) : null}
      <Feed keep={(clip) => clip.source === "generated"} skeletons={8} empty={<Empty />} />
      <Dock />
    </div>
  );
}
