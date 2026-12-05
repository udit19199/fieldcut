"use client";

import { type RefObject, useEffect, useState } from "react";
import { warmth } from "../shell/warm";
import { useStore } from "../store";

type FrameLoad = { wasmMs?: number; readyMs?: number; error?: string; fatal?: string };

export type Boot = {
  phase: "download" | "compile" | "start" | "ready" | "failed";
  ratio: number;
  error?: string;
};

export function useBoot(frame: RefObject<HTMLIFrameElement | null>, ready: boolean): Boot {
  const warm = useStore(warmth);
  const [load, setLoad] = useState<FrameLoad>({});

  useEffect(() => {
    if (ready) return;
    const timer = setInterval(() => {
      const next = (frame.current?.contentWindow as (Window & { filmcraftLoad?: FrameLoad }) | null)
        ?.filmcraftLoad;
      if (next) setLoad({ ...next });
    }, 120);
    return () => clearInterval(timer);
  }, [frame, ready]);

  if (ready || load.readyMs !== undefined) return { phase: "ready", ratio: 1 };
  if (load.error || load.fatal) return { phase: "failed", ratio: 0, error: load.error ?? load.fatal };
  if (load.wasmMs !== undefined) return { phase: "start", ratio: 1 };
  if (warm.state === "loading" && warm.total > 0)
    return { phase: "download", ratio: warm.loaded / warm.total };
  if (warm.state === "done") return { phase: "compile", ratio: 1 };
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
      <div className="float relative flex w-[min(420px,calc(100%-32px))] flex-col gap-3 rounded-2xl p-5">
        <p className="text-body font-medium text-danger">FilmCraft did not start</p>
        <p className="line-clamp-4 font-mono text-meta break-words text-muted">{boot.error}</p>
        <p className="text-meta text-faint">It needs WebGPU or WebGL2. Recent Chrome, Edge or Safari work.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="press h-8 self-start rounded-lg bg-accent px-3 text-label font-medium text-accent-ink"
        >
          Reload
        </button>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="float relative flex w-[min(380px,calc(100%-32px))] flex-col gap-3.5 rounded-2xl p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-body font-medium">{opening ? `Opening ${opening}` : "Starting the editor"}</p>
        <p className="font-mono text-meta text-muted tnum">
          {boot.phase === "download" && boot.ratio >= 0 ? `${Math.round(boot.ratio * 100)}%` : ""}
        </p>
      </div>
      <div className="relative h-1 overflow-hidden rounded-full bg-pressed">
        {boot.phase === "download" && boot.ratio >= 0 ? (
          <div
            className="absolute inset-0 origin-left rounded-full bg-accent transition-transform duration-[400ms] ease-(--ease-out)"
            style={{ transform: `scaleX(${boot.ratio})` }}
          />
        ) : (
          <div className="indeterminate absolute inset-0" />
        )}
      </div>
      <ol className="flex gap-4 text-meta">
        {PHASES.map((phase, index) => (
          <li
            key={phase.id}
            className={`flex items-center gap-1.5 ${index < at ? "text-muted" : index === at ? "text-text" : "text-faint"}`}
          >
            <span
              className={`size-1.5 rounded-full ${index < at ? "bg-muted" : index === at ? "bg-accent" : "bg-pressed"}`}
            />
            {phase.text}
          </li>
        ))}
      </ol>
      <p className={`text-meta text-faint ${megabytes > 0 ? "" : "hidden"}`}>
        FilmCraft is a {megabytes} MB WebAssembly editor. The browser keeps it after the first visit, so next
        time it opens in about a second.
      </p>
    </div>
  );
}

export function StageSkeleton() {
  return (
    <div aria-hidden="true" className="absolute inset-0 grid grid-rows-[32px_1fr_1.1fr] gap-px bg-line">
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
