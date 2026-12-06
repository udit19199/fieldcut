"use client";

import { type CSSProperties, useCallback, useEffect, useMemo, useState } from "react";
import type { EditSession } from "@/lib/session";
import { type Command, useCommands } from "../shell/commands";
import { warmth } from "../shell/warm";
import { useStore } from "../store";
import { ChatPanel } from "./chat-panel";
import { ConnectAgent } from "./connect-agent";
import { ContextBar } from "./context-bar";
import { BootCard, StageSkeleton, useBoot } from "./editor-boot";
import { EmptyEditor } from "./empty-editor";
import { ExportPanel } from "./export-status";
import { HookLab } from "./hook-lab";
import { ResizeHandle, usePanel } from "./panel";
import { useFrameFocus } from "./use-frame-focus";
import { useParamLoader } from "./use-param-loader";

const FRAME_SRC = "/filmcraft/index.html?empty&fresh&norecover&nowebcodecs";

type Tab = "chat" | "hooks" | "export";

const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "hooks", label: "Hook Lab" },
  { id: "export", label: "Export" },
];

export function EditView({ session }: { session: EditSession }) {
  const [labRunning, setLabRunning] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const panel = usePanel();
  const warm = useStore(warmth);
  const [frameSrc, setFrameSrc] = useState<string | null>(null);

  useEffect(() => {
    if (warm.state !== "loading") setFrameSrc((src) => src ?? FRAME_SRC);
  }, [warm.state]);

  useFrameFocus(session.frameRef, frameSrc);

  const cut = useCallback(() => {
    setLabRunning(true);
    setTab("hooks");
    session.cutHooks();
  }, [session.cutHooks]);

  const loader = useParamLoader(session, cut);
  const boot = useBoot(session.frameRef, session.status !== "loading");

  useEffect(() => {
    const wanted = TABS.find((item) => item.id === loader.tab);
    if (wanted) setTab(wanted.id);
  }, [loader.tab]);

  useEffect(() => {
    if (labRunning && session.status === "ready") setLabRunning(false);
  }, [labRunning, session.status]);

  const exporting = session.status === "exporting";
  const exportNow = useCallback(() => {
    setTab("export");
    panel.setOpen(true);
    if (!exporting) session.exportMp4();
  }, [exporting, session.exportMp4, panel.setOpen]);

  const togglePanel = useCallback(() => panel.setOpen((open) => !open), [panel.setOpen]);

  const commands = useMemo<Command[]>(
    () => [
      {
        id: "edit-panel",
        label: "Show or hide the assistant panel",
        group: "Editor",
        keys: "⌘ .",
        run: togglePanel,
      },
      { id: "edit-chat", label: "Chat with the editor", group: "Editor", run: () => setTab("chat") },
      { id: "edit-hooks", label: "Cut 3 hooks for this clip", group: "Editor", run: cut },
      { id: "edit-export", label: "Export MP4", group: "Editor", run: exportNow },
      { id: "edit-undo", label: "Undo the last edit", group: "Editor", run: session.undo },
    ],
    [cut, exportNow, session.undo, togglePanel],
  );
  useCommands("editor", commands);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === ".") {
        event.preventDefault();
        togglePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePanel]);

  const { clip } = session;
  const loadingClip = clip === null && (loader.opening !== null || session.status === "busy");
  const showEmpty = clip === null && !loadingClip;
  const booted = boot.phase === "ready";
  const megabytes = Math.round(warm.total / 1e6);

  const bootLine = booted
    ? null
    : boot.phase === "download" && boot.ratio >= 0
      ? `Loading the editor in the background · ${Math.round(boot.ratio * 100)}%`
      : "Loading the editor in the background…";

  return (
    <div
      className={`relative flex flex-col lg:h-dvh lg:flex-row ${showEmpty ? "" : "h-[calc(100dvh-60px-env(safe-area-inset-bottom))] md:h-dvh"}`}
      style={{ "--panel": `${panel.width}px` } as CSSProperties}
    >
      <section aria-label="Editor" className="relative flex min-w-0 shrink-0 flex-col lg:min-h-0 lg:flex-1">
        <ContextBar
          session={session}
          cutting={labRunning}
          opening={loadingClip ? loader.name : null}
          panelOpen={panel.open}
          onTogglePanel={togglePanel}
          onExport={exportNow}
        />
        <div className="relative lg:min-h-0 lg:flex-1">
          <iframe
            ref={session.frameRef}
            title="FilmCraft editor"
            tabIndex={-1}
            data-editor
            src={frameSrc ?? undefined}
            allow="fullscreen; clipboard-read; clipboard-write"
            className="absolute top-0 -left-[9999px] h-[720px] w-[1280px] border-0 bg-[#1b1c1f] lg:inset-0 lg:left-0 lg:h-full lg:w-full"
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
          {!showEmpty && (!booted || loadingClip) && (
            <div className="relative flex aspect-video items-center justify-center overflow-hidden lg:absolute lg:inset-0 lg:z-10 lg:aspect-auto">
              <StageSkeleton />
              <BootCard
                boot={booted ? { phase: "start", ratio: 1 } : boot}
                megabytes={megabytes}
                opening={loadingClip ? loader.name : null}
              />
            </div>
          )}
          {clip && session.originalUrl && (
            <figure className="flex flex-col gap-1.5 px-3 pt-3 pb-2 lg:hidden">
              <video
                src={session.originalUrl}
                className="media-frame aspect-video w-full rounded-xl bg-black object-contain"
                controls
                muted
                playsInline
                preload="metadata"
              />
              <figcaption className="text-meta text-faint">
                The original clip. The timeline shows on wider screens.
              </figcaption>
            </figure>
          )}
        </div>
      </section>
      <aside
        aria-label="Assistant"
        className={`relative min-h-0 flex-1 flex-col border-t border-line bg-bg lg:absolute lg:top-11 lg:right-0 lg:bottom-0 lg:z-30 lg:w-(--panel) lg:flex-none lg:border-t-0 lg:border-l lg:shadow-[var(--shadow-float)] lg:transition-[translate,visibility] lg:duration-(--duration-panel) lg:ease-(--ease-drawer) xl:relative xl:inset-auto xl:z-auto xl:shadow-none xl:transition-none ${showEmpty ? "hidden lg:flex" : "flex"} ${panel.open ? "" : "lg:invisible lg:translate-x-full xl:hidden"}`}
      >
        <ResizeHandle width={panel.width} onResize={panel.setWidth} />
        <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
          <div role="tablist" aria-label="Assistant" className="flex gap-0.5">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(event) => {
                  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                  if (step === 0) return;
                  event.preventDefault();
                  const next = TABS[(TABS.indexOf(item) + step + TABS.length) % TABS.length];
                  if (!next) return;
                  setTab(next.id);
                  document.getElementById(`tab-${next.id}`)?.focus();
                }}
                id={`tab-${item.id}`}
                className={`press relative h-8 rounded-lg px-2.5 text-label font-medium ${tab === item.id ? "bg-hover text-text" : "text-muted hover:text-text"}`}
              >
                {item.label}
                {item.id === "hooks" && labRunning && (
                  <span className="absolute top-1.5 right-1 size-1.5 rounded-full bg-accent" />
                )}
                {item.id === "export" && exporting && (
                  <span className="absolute top-1.5 right-1 size-1.5 rounded-full bg-accent" />
                )}
              </button>
            ))}
          </div>
          <ConnectAgent session={session} />
        </header>
        <ChatPanel session={session} hidden={tab !== "chat"} opening={loadingClip ? loader.name : null} />
        <HookLab
          session={session}
          hidden={tab !== "hooks"}
          running={labRunning || session.variants.some((variant) => variant.status === "cutting")}
          onCut={cut}
          onOpenSample={loader.openSample}
        />
        <ExportPanel session={session} hidden={tab !== "export"} />
      </aside>
    </div>
  );
}
