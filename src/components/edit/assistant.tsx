"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { lazy, Suspense, useState } from "react";

import type { EditSession } from "@/lib/session";

import { ChatPanel } from "./chat-panel";
import { ConnectAgent } from "./connect-agent";
import type { Tab } from "./tabs";
import { preloadAssistant, TABS } from "./tabs";

const HookLab = lazy(async () => await import("./hook-lab").then((module) => ({ default: module.HookLab })));
const ExportPanel = lazy(
  async () => await import("./export-status").then((module) => ({ default: module.ExportPanel })),
);

const PANEL = "flex min-h-0 flex-1 flex-col outline-offset-[-2px]";

function Pending() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 p-3">
      <div className="shimmer h-24 rounded-lg" />
      <div className="shimmer h-24 rounded-lg" />
    </div>
  );
}

export function Assistant({
  session,
  tab,
  onTab,
  labRunning,
  onCut,
  onOpenSample,
  opening,
  draft,
}: {
  session: EditSession;
  tab: Tab;
  onTab(tab: Tab): void;
  labRunning: boolean;
  onCut(): void;
  onOpenSample(): void;
  opening: string | null;
  draft: string | null;
}) {
  const [seen, setSeen] = useState<Tab[]>([tab]);
  if (!seen.includes(tab)) {
    setSeen([...seen, tab]);
  }
  const exporting = session.status === "exporting";
  const cutting = labRunning || session.variants.some((variant) => variant.status === "cutting");

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const next = TABS.find((item) => item.id === value);
        if (next) {
          onTab(next.id);
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className="border-line flex h-10 shrink-0 items-center gap-1 border-b px-2">
        <TabsList
          aria-label="Assistant"
          onPointerEnter={preloadAssistant}
          onFocus={preloadAssistant}
          className="flex gap-1 self-stretch"
        >
          {TABS.map((item) => (
            <TabsTab
              key={item.id}
              value={item.id}
              data-command={`tab-${item.id}`}
              className="press text-meta text-muted hover:text-text data-selected:text-text data-selected:after:bg-accent relative flex h-10 items-center px-2.5 after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent"
            >
              {item.label}
              {((item.id === "hooks" && labRunning) || (item.id === "export" && exporting)) && (
                <span aria-hidden="true" className="bg-text absolute top-2 right-1 size-1.5 rounded-full" />
              )}
            </TabsTab>
          ))}
        </TabsList>
        <ConnectAgent session={session} />
      </header>
      <TabsPanel value="chat" keepMounted className={PANEL}>
        <ChatPanel session={session} opening={opening} draft={draft} />
      </TabsPanel>
      <TabsPanel value="hooks" keepMounted className={PANEL}>
        {seen.includes("hooks") && (
          <Suspense fallback={<Pending />}>
            <HookLab session={session} running={cutting} onCut={onCut} onOpenSample={onOpenSample} />
          </Suspense>
        )}
      </TabsPanel>
      <TabsPanel value="export" keepMounted className={PANEL}>
        {seen.includes("export") && (
          <Suspense fallback={<Pending />}>
            <ExportPanel session={session} />
          </Suspense>
        )}
      </TabsPanel>
    </Tabs>
  );
}
