"use client";

import { useState } from "react";
import type { EditSession } from "@/lib/session";
import { formatDuration } from "../format";
import { IconDownload, IconRefresh } from "../icons";
import { useClock } from "../store";
import { button } from "../ui";
import { BeforeAfter } from "./before-after";
import { SessionError } from "./session-error";

function useSeconds(active: boolean): number {
  const [began, setBegan] = useState<number | null>(null);
  const now = useClock(500, active);
  if (active && began === null) setBegan(now);
  if (!active && began !== null) setBegan(null);
  return began === null ? 0 : Math.floor((now - began) / 1000);
}

export function ExportPanel({ session }: { session: EditSession }) {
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
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 [scrollbar-gutter:stable]">
      <SessionError text={session.error} />
      {session.clip === null ? (
        <p className="m-auto text-center text-meta text-muted">Open a clip to export it as an MP4.</p>
      ) : exporting ? (
        <div className="card flex flex-col gap-3 rounded-lg p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-meta font-medium">Rendering MP4</p>
            <p className="text-meta text-muted tnum">
              {Math.round(progress * 100)}% · {formatDuration(elapsed)}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Rendering MP4"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="relative h-1 overflow-hidden rounded-sm bg-pressed"
          >
            <div
              className="absolute inset-0 origin-left bg-text transition-transform duration-[400ms] ease-(--ease-out)"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>
          <p className="text-tag text-muted">
            The render runs in this browser. The page stays usable while it works.
          </p>
        </div>
      ) : session.exportUrl && session.originalUrl ? (
        <div className="enter flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <p className="mr-auto text-meta font-medium">Export ready</p>
            <button type="button" className={button("ghost", "sm")} onClick={session.exportMp4}>
              <IconRefresh />
              Export again
            </button>
            <a href={session.exportUrl} download="fieldcut-export.mp4" className={button("primary", "sm")}>
              <IconDownload />
              Download
            </a>
          </div>
          <BeforeAfter beforeUrl={session.originalUrl} afterUrl={session.exportUrl} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <dl className="card grid grid-cols-4 divide-x divide-line-soft rounded-lg py-3">
            {facts.map(([name, value]) => (
              <div key={name} className="flex min-w-0 flex-col gap-1 px-3">
                <dt className="text-tag text-muted">{name}</dt>
                <dd className="truncate text-meta tnum">{value}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            disabled={session.status !== "ready"}
            onClick={session.exportMp4}
            className={`${button("primary")} w-full`}
          >
            <IconDownload />
            Export MP4
          </button>
        </div>
      )}
    </div>
  );
}
