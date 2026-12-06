"use client";

import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { lazy, Suspense, useState } from "react";
import type { EditSession } from "@/lib/session";
import { ChatPanel } from "./chat-panel";
import { ConnectAgent } from "./connect-agent";
import type { RestoredRun } from "./saved-run";
import { TABS, type Tab } from "./tabs";

const HookLab = lazy(() => import("./hook-lab").then((module) => ({ default: module.HookLab })));
const ExportPanel = lazy(() => import("./export-status").then((module) => ({ default: module.ExportPanel })));

const PANEL = "flex min-h-0 flex-1 flex-col outline-offset-[-2px]";

function Pending() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 p-3">
      <div className="shimmer h-24 rounded-xl" />
      <div className="shimmer h-24 rounded-xl" />
    </div>
  );
}

export function Assistant({
  session,
  tab,
  onTab,
  labRunning,
  restored,
  onCut,
  onOpenSample,
  opening,
  draft,
}: {
  session: EditSession;
  tab: Tab;
  onTab(tab: Tab): void;
  labRunning: boolean;
  restored: RestoredRun | null;
  onCut(): void;
  onOpenSample(): void;
  opening: string | null;
  draft: string | null;
}) {
  const [seen, setSeen] = useState<Tab[]>([tab]);
  if (!seen.includes(tab)) setSeen([...seen, tab]);
  const exporting = session.status === "exporting";
  const cutting = labRunning || session.variants.some((variant) => variant.status === "cutting");

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const next = TABS.find((item) => item.id === value);
        if (next) onTab(next.id);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
        <TabsList aria-label="Assistant" className="relative isolate flex gap-0.5">
          <TabsIndicator className="absolute top-(--active-tab-top) left-(--active-tab-left) -z-10 h-(--active-tab-height) w-(--active-tab-width) rounded-lg bg-hover opacity-0 transition-[left,width] duration-(--duration) ease-(--ease-out) data-visible:opacity-100" />
          {TABS.map((item) => (
            <TabsTab
              key={item.id}
              value={item.id}
              className="press relative h-8 rounded-lg px-2.5 text-label font-medium text-muted hover:text-text data-selected:text-text"
            >
              {item.label}
              {((item.id === "hooks" && labRunning) || (item.id === "export" && exporting)) && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1 size-1.5 rounded-full bg-accent"
                />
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
            <HookLab
              session={session}
              restored={restored}
              running={cutting}
              onCut={onCut}
              onOpenSample={onOpenSample}
            />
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
