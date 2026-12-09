"use client";

import { useRouter } from "next/navigation";

import { IconX } from "@/components/ui/icons";
import { formatDuration } from "@/lib/format";

import { CardGridItem } from "../media/card-grid-parts";
import { button, FRAME, tag } from "../ui";
import type { Job, JobPhase } from "./use-generation";
import { dismissJob, isActive, retryJob, useElapsed } from "./use-generation";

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
        className={`pending border-line relative flex max-h-full max-w-full items-center justify-center rounded-sm border ${wide ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <span className="text-tag text-muted whitespace-nowrap">{aspect}</span>
      </div>
    </div>
  );
}

export function PendingTile({ job }: { job: Job }) {
  const router = useRouter();
  const capped = job.error?.includes("daily spend cap") ?? false;
  const active = isActive(job);
  const elapsed = useElapsed(job.startedAt, active);
  const { input } = job.request;
  const firstLine = input.prompt.split("\n")[0] ?? input.prompt;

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
              data-action="create.cancel"
              aria-label="Cancel this generation"
              onClick={() => {
                dismissJob(job.id);
              }}
              className="press hit border-line bg-bg text-muted hover:border-line-strong hover:text-text absolute top-2 right-2 flex size-7 items-center justify-center rounded-md border"
            >
              <IconX />
            </CardGridItem>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col gap-2 p-3">
            <span className="text-meta text-danger flex items-center gap-1.5">
              <IconX />
              Failed
            </span>
            <p className="text-tag text-muted line-clamp-2 break-words" title={job.error}>
              {job.error}
            </p>
            <div className="mt-auto flex gap-1.5">
              <CardGridItem
                value={`${job.id}:retry`}
                type="button"
                className={button("secondary", "xs")}
                data-action={capped ? "create.raise-cap" : "create.retry"}
                onClick={() => {
                  if (capped) {
                    router.push("/settings");
                  } else {
                    retryJob(job.id);
                  }
                }}
              >
                {capped ? "Raise cap" : "Retry"}
              </CardGridItem>
              <CardGridItem
                value={`${job.id}:dismiss`}
                type="button"
                className={button("ghost", "xs")}
                data-action="create.dismiss"
                onClick={() => {
                  dismissJob(job.id);
                }}
              >
                Dismiss
              </CardGridItem>
            </div>
          </div>
        )}
      </div>
      <h3 className="text-meta truncate" title={input.prompt}>
        {firstLine}
      </h3>
    </article>
  );
}
