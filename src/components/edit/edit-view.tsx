"use client";

import { createLocalStorage } from "@ui-sdk/core";
import { resizableStorageKey } from "@ui-sdk/core/resizable";
import {
  createResizableController,
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import type { ComponentProps } from "react";
import { useCallback, useState, useSyncExternalStore } from "react";

import { island } from "@/components/ui/island";
import type { EditSession } from "@/lib/session";
import { useStore } from "@/lib/store";

import { warmth } from "../shell/warm";
import type { Assistant as AssistantView } from "./assistant";
import { ContextBar } from "./context-bar";
import { useBoot } from "./editor-boot";
import { Stage } from "./stage";
import type { Tab } from "./tabs";
import { TAB, TABS } from "./tabs";
import { useParamLoader } from "./use-param-loader";

const ASSISTANT = "assistant";
const LAYOUT = "fieldcut.assistant";
const savedLayout = createLocalStorage(resizableStorageKey(LAYOUT));

const savedOpen = () => {
  const layout: Record<string, number[]> = JSON.parse(savedLayout.get() ?? "{}");
  return layout[`editor,${ASSISTANT}`]?.[1] !== 0;
};

const PHONE = "(max-width: 1023px)";

const isPhone = () => window.matchMedia(PHONE).matches;

function watchPhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

const pickTab = (id: string | null) => TABS.find((item) => item.id === id)?.id;

const Assistant = island<ComponentProps<typeof AssistantView>>(
  async () => await import("./assistant").then((module) => ({ default: module.Assistant })),
  ({ tab }) => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line flex h-10 shrink-0 items-center gap-1 border-b px-2">
        {TABS.map((item) => (
          <span
            key={item.id}
            data-selected={item.id === tab ? "" : undefined}
            className={`${TAB} data-selected:after:bg-accent after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full`}
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  ),
);

export function EditView({ session }: { session: EditSession }) {
  const [labRunning, setLabRunning] = useState(false);
  const [resize] = useState(() => createResizableController());
  const [panelChoice, setPanelOpen] = useState<boolean | null>(null);
  const openWhenSaved = useSyncExternalStore(savedLayout.subscribe, savedOpen, () => true);
  const panelOpen = panelChoice ?? openWhenSaved;
  const warm = useStore(warmth);

  const cut = useCallback(async () => {
    setLabRunning(true);
    setTab("hooks");
    await session.cutHooks();
    setLabRunning(false);
  }, [session.cutHooks]);

  const loader = useParamLoader(session, cut);
  const boot = useBoot(session.status !== "loading");
  const [tab, setTab] = useState<Tab>(() => pickTab(loader.tab) ?? "chat");
  const [askedTab, setAskedTab] = useState(loader.tab);
  if (askedTab !== loader.tab) {
    setAskedTab(loader.tab);
    const wanted = pickTab(loader.tab);
    if (wanted) {
      setTab(wanted);
    }
  }

  const phone = useSyncExternalStore(watchPhone, isPhone, () => false);

  const showPanel = useCallback(
    (open: boolean) => {
      if (open) {
        resize.expand(ASSISTANT);
      } else {
        resize.collapse(ASSISTANT);
      }
      setPanelOpen(open);
    },
    [resize],
  );

  const togglePanel = useCallback(() => {
    showPanel(resize.isCollapsed(ASSISTANT));
  }, [resize, showPanel]);

  const exporting = session.status === "exporting";
  const exportNow = useCallback(() => {
    setTab("export");
    showPanel(true);
    if (!exporting) {
      session.exportMp4();
    }
  }, [exporting, session.exportMp4, showPanel]);

  useShortcut("mod+.", togglePanel, { description: "Show or hide the assistant panel" });

  const { clip } = session;
  const loadingClip = clip === null && (loader.opening !== null || session.status === "busy");
  const showEmpty = clip === null && !loadingClip;
  const opening = loadingClip ? loader.name : null;

  return (
    <Resizable
      controller={resize}
      autoSaveId={LAYOUT}
      onLayoutCommit={(layout) => {
        setPanelOpen((layout[1] ?? 0) > 0);
      }}
      className={`relative max-lg:flex-col! lg:h-[calc(100dvh-var(--nav))] ${showEmpty ? "" : "h-[calc(100dvh-var(--nav))]"}`}
    >
      <ResizablePanel
        id="editor"
        minSize="560px"
        render={<section aria-label="Editor" />}
        className="relative flex min-w-0 flex-col max-lg:flex-[0_0_auto]! lg:min-h-0 lg:max-xl:flex-1!"
      >
        <ContextBar
          session={session}
          cutting={labRunning}
          opening={opening}
          panelOpen={panelOpen}
          exportOpen={tab === "export"}
          onTogglePanel={togglePanel}
          onExport={exportNow}
        />
        <Stage
          session={session}
          warm={warm}
          boot={boot}
          showEmpty={showEmpty}
          opening={opening}
          loader={loader}
        />
      </ResizablePanel>
      <ResizableHandle
        aria-label="Resize the assistant panel"
        className="bg-line data-dragging:after:bg-line-strong data-hovering:after:bg-line-strong focus-visible:after:bg-accent relative z-10 hidden w-px outline-none after:absolute after:inset-y-0 after:-left-px after:w-[3px] xl:block"
      />
      <ResizablePanel
        id={ASSISTANT}
        defaultSize="392px"
        minSize="340px"
        maxSize="560px"
        collapsible={!phone}
        render={<aside aria-label="Assistant" />}
        className={`border-line bg-bg relative min-h-0 flex-col border-t max-lg:flex-1! lg:border-t-0 lg:data-collapsed:invisible lg:max-xl:absolute lg:max-xl:top-10 lg:max-xl:right-0 lg:max-xl:bottom-0 lg:max-xl:z-30 lg:max-xl:w-[392px]! lg:max-xl:border-l lg:max-xl:shadow-[var(--shadow-float)] lg:max-xl:transition-[translate,visibility] lg:max-xl:motion-reduce:transition-none lg:max-xl:duration-(--duration-panel) lg:max-xl:ease-(--ease-drawer) lg:max-xl:data-collapsed:translate-x-full ${showEmpty ? "hidden lg:flex" : "flex"}`}
      >
        <Assistant
          session={session}
          tab={tab}
          onTab={setTab}
          labRunning={labRunning}
          onCut={cut}
          onOpenSample={loader.openSample}
          opening={opening}
          draft={loader.draft}
        />
      </ResizablePanel>
    </Resizable>
  );
}
