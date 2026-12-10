"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { FrameLoad } from "@/lib/filmcraft/types";
import { useStore } from "@/lib/store";

import { warmth } from "../shell/warm";
import { button } from "../ui";

export interface Boot {
  phase: "download" | "compile" | "start" | "ready" | "failed";
  ratio: number;
  error?: string;
}

const NONE: FrameLoad = {};
let last = { json: "{}", load: NONE };

function readLoad(): FrameLoad {
  const frame = document.querySelector<HTMLIFrameElement>("iframe[data-editor]");
  const next = frame?.contentWindow?.filmcraftLoad;
  const json = JSON.stringify(next ?? NONE);
  if (json !== last.json) {
    last = { json, load: { ...next } };
  }
  return last.load;
}

export function useBoot(ready: boolean): Boot {
  const warm = useStore(warmth);
  const subscribe = useCallback(
    (tick: () => void) => {
      if (ready) {
        return () => {};
      }
      const timer = setInterval(tick, 120);
      return () => {
        clearInterval(timer);
      };
    },
    [ready],
  );
  const load = useSyncExternalStore(subscribe, readLoad, () => NONE);

  if (ready || load.readyMs !== undefined) {
    return { phase: "ready", ratio: 1 };
  }
  if (load.error || load.fatal) {
    return { phase: "failed", ratio: 0, error: load.error ?? load.fatal };
  }
  if (load.wasmMs !== undefined) {
    return { phase: "start", ratio: 1 };
  }
  if (warm.state === "loading" && warm.total > 0) {
    return { phase: "download", ratio: warm.loaded / warm.total };
  }
  if (warm.state === "done") {
    return { phase: "compile", ratio: 1 };
  }
  return { phase: "download", ratio: -1 };
}

const PHASES: { id: Boot["phase"]; text: string }[] = [
  { id: "download", text: "Download" },
  { id: "compile", text: "Compile" },
  { id: "start", text: "Start" },
];

const ORDER: Boot["phase"][] = ["download", "compile", "start", "ready"];

export function BootCard({
  boot,
  megabytes,
  opening,
}: {
  boot: Boot;
  megabytes: number;
  opening: string | null;
}) {
  const at = ORDER.indexOf(boot.phase);
  if (boot.phase === "failed") {
    return (
      <div className="float relative flex w-[min(420px,calc(100%-32px))] flex-col gap-3 rounded-lg p-5">
        <p className="text-danger font-medium">FilmCraft did not start</p>
        <p className="text-tag text-muted line-clamp-4 break-words">{boot.error}</p>
        <p className="text-tag text-muted">It needs WebGPU or WebGL2. Recent Chrome, Edge or Safari work.</p>
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
          className={`${button("primary", "sm")} self-start`}
        >
          Reload
        </button>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="float relative flex w-[min(380px,calc(100%-32px))] flex-col gap-3.5 rounded-lg p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-meta font-medium">{opening ? `Opening ${opening}` : "Starting the editor"}</p>
        <p className="text-meta text-muted tnum">
          {boot.phase === "download" && boot.ratio >= 0 ? `${Math.round(boot.ratio * 100)}%` : ""}
        </p>
      </div>
      <div className="bg-pressed relative h-1 overflow-hidden rounded-sm">
        {boot.phase === "download" && boot.ratio >= 0 ? (
          <div
            className="bg-text absolute inset-0 origin-left transition-transform duration-[400ms] ease-(--ease-out) motion-reduce:transition-none"
            style={{ transform: `scaleX(${boot.ratio})` }}
          />
        ) : (
          <div className="indeterminate absolute inset-0" />
        )}
      </div>
      <ol className="text-tag flex gap-4">
        {PHASES.map((phase, index) => (
          <li
            key={phase.id}
            className={`flex items-center gap-1.5 ${index < at ? "text-muted" : index === at ? "text-text" : "text-faint"}`}
          >
            <span
              className={`size-1.5 rounded-full ${index < at ? "bg-muted" : index === at ? "bg-text" : "bg-pressed"}`}
            />
            {phase.text}
          </li>
        ))}
      </ol>
      <p className={`text-tag text-muted ${megabytes > 0 ? "" : "hidden"}`}>
        {megabytes} MB, downloaded once. Later visits open in about a second.
      </p>
    </div>
  );
}

export function StageSkeleton() {
  return (
    <div aria-hidden="true" className="bg-line absolute inset-0 grid grid-rows-[32px_1fr_1.1fr] gap-px">
      <div className="bg-surface" />
      <div className="grid grid-cols-[1fr_1fr_0.8fr] gap-px">
        <div className="shimmer rounded-none" />
        <div className="shimmer rounded-none" />
        <div className="shimmer rounded-none" />
      </div>
      <div className="grid grid-cols-[0.7fr_0.2fr_2fr_0.25fr] gap-px">
        <div className="shimmer rounded-none" />
        <div className="shimmer rounded-none" />
        <div className="shimmer rounded-none" />
        <div className="shimmer rounded-none" />
      </div>
    </div>
  );
}
