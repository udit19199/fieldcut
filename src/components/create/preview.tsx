"use client";

import { formatDuration, formatPrice } from "../format";
import { IconRefresh, IconX } from "../icons";
import { FRAME } from "../library/clip-card";
import { button } from "../ui";
import { dismissJob, isActive, type Job, type JobPhase, retryJob, useElapsed } from "./use-generation";

const FAILED_FRAME = FRAME.replace("aspect-video", "");

const PHASE_TEXT: Record<JobPhase, string> = {
  submitting: "Sending",
  queued: "Queued",
  running: "Generating",
  saving: "Saving",
  done: "Done",
  failed: "Failed",
};

export function PendingTile({ job }: { job: Job }) {
  const active = isActive(job);
  const elapsed = useElapsed(job.startedAt, active);
  const { input } = job.request;
  const meta = [
    job.modelLabel,
    input.durationS ? `${input.durationS}s` : null,
    input.aspect,
    formatPrice(job.costUsd),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="enter flex flex-col gap-2.5" aria-busy={active}>
      <div className={active ? `${FRAME} shimmer` : FAILED_FRAME}>
        {active ? (
          <>
            <span className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-1 text-meta font-medium">
              <span className="spinner size-3 text-accent" />
              {PHASE_TEXT[job.phase]}
            </span>
            <span className="absolute right-2.5 bottom-2.5 font-mono text-meta text-muted tnum">
              {formatDuration(elapsed)}
            </span>
            <span className="indeterminate absolute inset-x-0 bottom-0 h-0.5 overflow-hidden" />
            <button
              type="button"
              aria-label="Cancel this generation"
              onClick={() => dismissJob(job.id)}
              className="press hit absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-faint hover:bg-black/40 hover:text-text"
            >
              <IconX size={16} />
            </button>
          </>
        ) : (
          <div className="flex min-h-[124px] flex-col justify-between gap-2 p-3">
            <span className="flex items-center gap-1.5 text-meta font-medium text-danger">
              <IconX size={14} />
              Failed
            </span>
            <p className="text-meta break-words text-muted">{job.error}</p>
            <div className="flex gap-1.5">
              <button type="button" className={button("secondary", "xs")} onClick={() => retryJob(job.id)}>
                <IconRefresh size={14} />
                Retry
              </button>
              <button type="button" className={button("ghost", "xs")} onClick={() => dismissJob(job.id)}>
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="min-w-0 px-0.5">
        <h3 className="truncate text-label font-medium" title={input.prompt}>
          {input.prompt}
        </h3>
        <p className="truncate text-meta text-faint tnum">{meta}</p>
      </div>
    </article>
  );
}
