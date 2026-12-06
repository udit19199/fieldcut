"use client";

import { type ComponentProps, type CSSProperties, useEffect, useRef, useState } from "react";
import { frameChrome } from "@/lib/filmcraft/workspace";
import type { EditSession } from "@/lib/session";
import { island } from "../island";
import type { Warmth } from "../shell/warm";
import { type Boot, BootCard, StageSkeleton } from "./editor-boot";
import type { EmptyEditor as EmptyEditorView } from "./empty-editor";
import { PhonePreview } from "./phone-preview";
import { useFrameFocus } from "./use-frame-focus";
import type { useParamLoader } from "./use-param-loader";

const EmptyEditor = island<ComponentProps<typeof EmptyEditorView>>(
  () => import("./empty-editor").then((module) => ({ default: module.EmptyEditor })),
  () => <div className="min-h-full bg-bg" />,
);

const FRAME_SRC = "/filmcraft/index.html?empty&fresh&norecover&nowebcodecs";

export function Stage({
  session,
  warm,
  boot,
  showEmpty,
  opening,
  loader,
}: {
  session: EditSession;
  warm: Warmth;
  boot: Boot;
  showEmpty: boolean;
  opening: string | null;
  loader: ReturnType<typeof useParamLoader>;
}) {
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [chrome, setChrome] = useState(() => frameChrome(0));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const next = frameChrome(element.clientWidth);
      setChrome((current) => (current.top === next.top ? current : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (warm.state !== "loading") setFrameSrc((src) => src ?? FRAME_SRC);
  }, [warm.state]);

  useFrameFocus(session.frameRef, frameSrc);

  const booted = boot.phase === "ready";
  const megabytes = Math.round(warm.total / 1e6);
  const bootLine = booted
    ? null
    : boot.phase === "download" && boot.ratio >= 0
      ? `Loading the editor in the background · ${Math.round(boot.ratio * 100)}%`
      : "Loading the editor in the background…";

  return (
    <div
      ref={box}
      className="relative lg:min-h-0 lg:flex-1 lg:overflow-hidden"
      style={{ "--chrome-top": `${chrome.top}px`, "--chrome-bottom": `${chrome.bottom}px` } as CSSProperties}
    >
      <iframe
        ref={session.frameRef}
        title="FilmCraft editor"
        tabIndex={-1}
        data-editor
        src={frameSrc ?? undefined}
        allow="fullscreen; clipboard-read; clipboard-write"
        className="absolute top-0 -left-[9999px] h-[720px] w-[1280px] border-0 bg-[#1b1c1f] lg:-top-(--chrome-top) lg:left-0 lg:h-[calc(100%+var(--chrome-top)+var(--chrome-bottom))] lg:w-full"
      />
      {showEmpty && (
        <div className="relative lg:absolute lg:inset-0 lg:z-10 lg:overflow-y-auto">
          <EmptyEditor
            onOpen={loader.open}
            onSample={loader.openSample}
            loadError={loader.error}
            booting={bootLine}
          />
        </div>
      )}
      {!showEmpty && (!booted || opening) && (
        <div className="relative flex aspect-video items-center justify-center overflow-hidden lg:absolute lg:inset-0 lg:z-10 lg:aspect-auto">
          <StageSkeleton />
          <BootCard
            boot={booted ? { phase: "start", ratio: 1 } : boot}
            megabytes={megabytes}
            opening={opening}
          />
        </div>
      )}
      {session.clip && session.originalUrl && (
        <PhonePreview originalUrl={session.originalUrl} preview={session.preview} />
      )}
    </div>
  );
}
