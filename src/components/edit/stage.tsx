"use client";

import type { ComponentProps } from "react";

import { island } from "@/components/ui/island";
import { frameChrome } from "@/lib/filmcraft/workspace";
import type { EditSession } from "@/lib/session";
import { useHydrated } from "@/lib/store";

import type { Warmth } from "../shell/warm";
import type { Boot } from "./editor-boot";
import { BootCard, StageSkeleton } from "./editor-boot";
import type { EmptyEditor as EmptyEditorView } from "./empty-editor";
import { IncomingClip } from "./incoming-clip";
import { PhonePreview } from "./phone-preview";
import { holdFrameFocus } from "./use-frame-focus";
import type { useParamLoader } from "./use-param-loader";

const EmptyEditor = island<ComponentProps<typeof EmptyEditorView>>(
  async () => await import("./empty-editor").then((module) => ({ default: module.EmptyEditor })),
  () => <div className="bg-bg min-h-full" />,
);

const FRAME_SRC = "/filmcraft/index.html?empty&fresh&norecover&nowebcodecs&host=parent";

function trackChrome(element: HTMLDivElement) {
  const observer = new ResizeObserver(() => {
    const { top, bottom } = frameChrome(element.clientWidth);
    element.style.setProperty("--chrome-top", `${top}px`);
    element.style.setProperty("--chrome-bottom", `${bottom}px`);
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}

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
  const framed = useHydrated() && warm.state !== "loading";

  const booted = boot.phase === "ready";
  const incoming = boot.phase === "failed" ? null : loader.incoming;
  const megabytes = Math.round(warm.total / 1e6);
  const bootLine = booted
    ? null
    : boot.phase === "download" && boot.ratio >= 0
      ? `Loading the editor in the background · ${Math.round(boot.ratio * 100)}%`
      : "Loading the editor in the background…";

  return (
    <div
      ref={trackChrome}
      className="lg:border-line-soft relative lg:m-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:rounded-lg lg:border"
    >
      <iframe
        ref={session.frameRef}
        title="FilmCraft editor"
        tabIndex={-1}
        data-editor
        src={framed ? FRAME_SRC : undefined}
        onLoad={framed ? holdFrameFocus : undefined}
        allow="fullscreen; clipboard-read; clipboard-write"
        className="absolute top-0 -left-[9999px] h-[720px] w-[1280px] border-0 bg-black lg:-top-(--chrome-top) lg:left-0 lg:h-[calc(100%+var(--chrome-top)+var(--chrome-bottom))] lg:w-full"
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
      {!showEmpty && incoming && <IncomingClip url={incoming} boot={boot} />}
      {!showEmpty && !incoming && (!booted || opening) && (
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
        <PhonePreview
          key={session.preview?.url}
          originalUrl={session.originalUrl}
          preview={session.preview}
        />
      )}
    </div>
  );
}
