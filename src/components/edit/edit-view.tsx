"use client";

import { useState } from "react";
import type { EditSession } from "@/lib/session";
import { IconDownload } from "../icons";
import { button } from "../ui";
import { ChatPanel } from "./chat-panel";
import { EmptyEditor } from "./empty-editor";
import { ExportStatus } from "./export-status";
import { HookLab } from "./hook-lab";
import { useParamLoader } from "./use-param-loader";

type Tab = "chat" | "hooks";

const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "hooks", label: "Hook Lab" },
];

export function EditView({ session }: { session: EditSession }) {
  const { lab, error } = useParamLoader(session);
  const [tab, setTab] = useState<Tab>(lab ? "hooks" : "chat");
  const exporting = session.status === "exporting";

  return (
    <div className="flex flex-col wide:grid wide:h-dvh wide:min-h-[560px] wide:grid-cols-[minmax(900px,1fr)_400px]">
      <section className="relative min-w-0">
        <iframe
          ref={session.frameRef}
          title="FilmCraft editor"
          src="/filmcraft/index.html?empty&fresh&norecover&nowebcodecs"
          allow="fullscreen; clipboard-read; clipboard-write"
          className="absolute top-0 -left-[9999px] h-[720px] w-[1280px] border-0 bg-bg wide:inset-0 wide:left-0 wide:h-full wide:w-full"
        />
        {session.clip === null ? (
          <EmptyEditor session={session} loadError={error} />
        ) : (
          session.originalUrl && (
            <div className="flex flex-col gap-3 p-4 wide:hidden">
              <video
                src={session.originalUrl}
                className="aspect-video w-full rounded-2xl bg-black object-contain"
                controls
                muted
                playsInline
              />
              <p className="text-[13px] text-muted">The timeline needs a wider screen.</p>
            </div>
          )
        )}
      </section>
      <aside
        aria-label="Assistant"
        className="flex h-[min(760px,85dvh)] min-h-0 flex-col border-t border-line bg-bg wide:h-dvh wide:border-t-0 wide:border-l"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
          <div role="tablist" aria-label="Assistant" className="flex gap-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`press h-9 rounded-lg px-3 text-sm font-medium ${tab === item.id ? "bg-raised text-text" : "text-muted hover:text-text"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={session.clip === null || session.status !== "ready"}
            onClick={session.exportMp4}
            className={button("secondary", "sm")}
          >
            {exporting ? <span className="spinner size-3.5" /> : <IconDownload size={16} />}
            Export MP4
          </button>
        </header>
        <ExportStatus session={session} />
        <ChatPanel session={session} hidden={tab !== "chat"} />
        <HookLab session={session} hidden={tab !== "hooks"} />
      </aside>
    </div>
  );
}
