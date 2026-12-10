import { memo } from "react";

import { Picture } from "@/components/ui/picture";
import type { AgentStep } from "@/lib/contract";
import { formatMs, summarizeArgs } from "@/lib/format";

import { StatusIcon } from "./status-icon";

export const StepRow = memo(({ step, onZoom }: { step: AgentStep; onZoom(url: string): void }) => {
  const summary = summarizeArgs(step.args);
  const { frameUrl } = step;
  return (
    <div className="enter card flex items-center gap-3 rounded-lg p-2 pl-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex h-5 items-center gap-2">
          <StatusIcon status={step.status} />
          <span className="text-meta min-w-0 flex-1 truncate" title={`Answered by ${step.servedBy}`}>
            {step.tool}
          </span>
          <span className="legend tnum shrink-0">{step.ms === undefined ? "" : formatMs(step.ms)}</span>
        </div>
        {summary && (
          <p className="text-tag text-muted truncate pl-6" title={summary}>
            {summary}
          </p>
        )}
        {step.status === "error" && step.result && (
          <p className="text-tag text-danger pl-6 break-words">
            <span className="legend text-text">Failed</span> {step.result}
          </p>
        )}
      </div>
      {frameUrl && (
        <button
          type="button"
          className="press media-frame hover:border-line-strong relative aspect-video w-28 shrink-0 overflow-hidden rounded-sm bg-black"
          onClick={() => {
            onZoom(frameUrl);
          }}
        >
          <Picture src={frameUrl} alt="" sizes="112px" className="object-cover" />
          <span className="sr-only">Open the checked frame</span>
        </button>
      )}
    </div>
  );
});
