"use client";

import { formatDuration, formatPrice } from "../format";
import { IconRefresh, IconX } from "../icons";
import { CardGridItem } from "../media/card-grid-parts";
import { button, FRAME, tag } from "../ui";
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
        className={`pending relative flex max-h-full max-w-full items-center justify-center rounded-sm border border-line ${wide ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <span className="text-tag whitespace-nowrap text-muted">{aspect}</span>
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
    <article className="enter flex flex-col gap-3" aria-busy={active}>
      <div className={FRAME}>
        {active ? (
          <>
            <Placeholder aspect={input.aspect} />
            <span className={`absolute top-3 left-3 gap-1.5 ${tag()}`}>
              <span className="spinner size-2.5" />
              {PHASE_TEXT[job.phase]}
            </span>
            <span className={`absolute right-3 bottom-3 ${tag()}`}>{formatDuration(elapsed)}</span>
            <span className="indeterminate absolute inset-x-0 bottom-0 h-0.5 overflow-hidden" />
            <CardGridItem
              value={`${job.id}:cancel`}
              type="button"
              aria-label="Cancel this generation"
              onClick={() => dismissJob(job.id)}
              className="press hit absolute top-2 right-2 flex size-7 items-center justify-center rounded-md border border-line bg-bg text-muted hover:border-line-strong hover:text-text"
            >
              <IconX />
            </CardGridItem>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col gap-2 p-3">
            <span className="flex items-center gap-1.5 text-meta text-danger">
              <IconX />
              Failed
            </span>
            <p className="line-clamp-2 text-tag break-words text-muted" title={job.error}>
              {job.error}
            </p>
            <div className="mt-auto flex gap-1.5">
              <CardGridItem
                value={`${job.id}:retry`}
                type="button"
                className={button("secondary", "xs")}
                onClick={() => retryJob(job.id)}
              >
                <IconRefresh />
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
      <div className="min-w-0">
        <h3 className="truncate text-meta" title={input.prompt}>
          {firstLine}
        </h3>
        <p className="truncate text-tag text-muted">{meta}</p>
      </div>
    </article>
  );
}
