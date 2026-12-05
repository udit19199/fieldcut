"use client";

import { useEffect, useState } from "react";
import type { EditSession } from "@/lib/session";
import { formatDuration } from "../format";
import { IconDownload, IconRefresh } from "../icons";
import { button } from "../ui";
import { BeforeAfter } from "./before-after";

function useSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return;
    const began = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 500);
    return () => clearInterval(timer);
  }, [active]);
  return seconds;
}

export function ExportPanel({ session, hidden }: { session: EditSession; hidden: boolean }) {
  const exporting = session.status === "exporting" || session.exportProgress !== null;
  const elapsed = useSeconds(exporting);
  const progress = Math.min(1, Math.max(0, session.exportProgress ?? 0));
  const { timeline } = session;
  const facts: [string, string][] = timeline
    ? [
        ["Length", formatDuration(timeline.durationS)],
        ["Frame", `${timeline.width}×${timeline.height}`],
        ["Rate", `${Math.round(timeline.fps * 100) / 100} fps`],
        ["Clips", String(timeline.video.length)],
      ]
    : [];

  return (
    <div role="tabpanel" hidden={hidden} className={`${hidden ? "hidden" : "flex"} min-h-0 flex-1 flex-col`}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 [scrollbar-gutter:stable]">
        {session.clip === null ? (
          <p className="m-auto max-w-[28ch] text-center text-muted">
            Open a clip, edit it, then export an MP4 here.
          </p>
        ) : exporting ? (
          <div className="flex flex-col gap-3 rounded-xl p-4 shadow-[inset_0_0_0_1px_var(--color-line-2)]">
            <div className="flex items-baseline justify-between">
              <p className="text-label font-medium">Rendering MP4</p>
              <p className="font-mono text-meta text-muted tnum">
                {Math.round(progress * 100)}% · {formatDuration(elapsed)}
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="Rendering MP4"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              className="relative h-1.5 overflow-hidden rounded-full bg-pressed"
            >
              <div
                className="absolute inset-0 origin-left rounded-full bg-accent transition-transform duration-[400ms] ease-(--ease-out)"
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
            <p className="text-meta text-faint">
              The render runs inside the editor. This page stays usable: switch tabs, read the chat or leave
              this panel open.
            </p>
          </div>
        ) : session.exportUrl && session.originalUrl ? (
          <div className="enter flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <p className="mr-auto text-label font-medium">Export ready</p>
              <button type="button" className={button("ghost", "sm")} onClick={session.exportMp4}>
                <IconRefresh size={14} />
                Again
              </button>
              <a href={session.exportUrl} download="fieldcut-export.mp4" className={button("primary", "sm")}>
                <IconDownload size={16} />
                Download
              </a>
            </div>
            <BeforeAfter beforeUrl={session.originalUrl} afterUrl={session.exportUrl} />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-2 gap-2">
              {facts.map(([name, value]) => (
                <div key={name} className="card rounded-lg px-3 py-2.5">
                  <dt className="text-caps font-medium text-faint uppercase">{name}</dt>
                  <dd className="mt-1 font-mono text-label tnum">{value}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              disabled={session.status !== "ready"}
              onClick={session.exportMp4}
              className={`${button("primary")} w-full`}
            >
              <IconDownload size={16} />
              Export MP4
            </button>
            <p className="text-meta text-faint">
              Renders the current timeline in your browser, then shows it next to the original.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
