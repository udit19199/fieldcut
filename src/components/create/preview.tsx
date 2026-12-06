"use client";

import { formatDuration, formatPrice } from "../format";
import { IconRefresh, IconX } from "../icons";
import { CardGridItem } from "../media/card-grid-parts";
import { button, FRAME } from "../ui";
import { dismissJob, isActive, type Job, type JobPhase, retryJob, useElapsed } from "./use-generation";

const PHASE_TEXT: Record<JobPhase, string> = {
  submitting: "Sending",
  queued: "Queued",
  running: "Generating",
  saving: "Saving",
  done: "Done",
  failed: "Failed",
};

function Placeholder({ aspect }: { aspect: string }) {
  const parts = aspect.split(":").map(Number);
  const [width = 16, height = 9] = parts.length === 2 && parts.every((part) => part > 0) ? parts : [];
  const wide = width / height >= 16 / 9;
  return (
    <div className="absolute inset-0 flex items-center justify-center p-2">
      <div
        className={`pending relative flex max-h-full max-w-full items-center justify-center rounded-lg shadow-[inset_0_0_0_1px_var(--color-line-2)] ${wide ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <span className="font-mono text-meta whitespace-nowrap text-faint tnum">{aspect}</span>
      </div>
    </div>
  );
}

export function PendingTile({ job }: { job: Job }) {
  const active = isActive(job);
  const elapsed = useElapsed(job.startedAt, active);
  const { input } = job.request;
  const firstLine = input.prompt.split("\n")[0] ?? input.prompt;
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
      <div className={FRAME}>
        {active ? (
          <>
            <Placeholder aspect={input.aspect} />
            <span className="absolute top-3.5 left-3.5 flex items-center gap-1.5 rounded-full bg-black/50 px-2 py-1 text-meta font-medium backdrop-blur-sm">
              <span className="spinner size-3 text-accent" />
              {PHASE_TEXT[job.phase]}
            </span>
            <span className="absolute right-3.5 bottom-3.5 rounded-full bg-black/50 px-1.5 py-0.5 font-mono text-meta text-muted tnum backdrop-blur-sm">
              {formatDuration(elapsed)}
            </span>
            <span className="indeterminate absolute inset-x-0 bottom-0 h-0.5 overflow-hidden" />
            <CardGridItem
              value={`${job.id}:cancel`}
              type="button"
              aria-label="Cancel this generation"
              onClick={() => dismissJob(job.id)}
              className="press hit absolute top-3 right-3 flex size-7 items-center justify-center rounded-md bg-black/50 text-muted backdrop-blur-sm hover:bg-black/70 hover:text-text"
            >
              <IconX size={16} />
            </CardGridItem>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col gap-1.5 p-3">
            <span className="flex items-center gap-1.5 text-meta font-medium text-danger">
              <IconX size={14} />
              Failed
            </span>
            <p className="line-clamp-2 text-meta break-words text-muted" title={job.error}>
              {job.error}
            </p>
            <div className="mt-auto flex gap-1.5">
              <CardGridItem
                value={`${job.id}:retry`}
                type="button"
                className={button("secondary", "xs")}
                onClick={() => retryJob(job.id)}
              >
                <IconRefresh size={14} />
                Retry
              </CardGridItem>
              <CardGridItem
                value={`${job.id}:dismiss`}
                type="button"
                className={button("ghost", "xs")}
                onClick={() => dismissJob(job.id)}
              >
                Dismiss
              </CardGridItem>
            </div>
          </div>
        )}
      </div>
      <div className="min-w-0 px-0.5">
        <h3 className="truncate text-label font-medium" title={input.prompt}>
          {firstLine}
        </h3>
        <p className="truncate text-meta text-faint tnum">{meta}</p>
      </div>
    </article>
  );
}
