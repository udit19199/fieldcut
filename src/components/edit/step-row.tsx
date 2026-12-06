import { memo } from "react";
import type { AgentStep } from "@/lib/contract";
import { formatMs, shortModel, summarizeArgs } from "../format";
import { Picture } from "../picture";
import { StatusIcon } from "./status-icon";

export const StepRow = memo(function StepRow({
  step,
  onZoom,
}: {
  step: AgentStep;
  onZoom(url: string): void;
}) {
  const summary = summarizeArgs(step.args);
  const { frameUrl } = step;
  return (
    <div className="enter card flex items-center gap-3 rounded-lg py-2 pr-2 pl-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex h-5 items-center gap-2">
          <StatusIcon status={step.status} />
          <span className="shrink-0 font-mono text-label">{step.tool}</span>
          <span
            className="min-w-0 flex-1 truncate font-mono text-[11px] text-faint"
            title={`Answered by ${step.servedBy}`}
          >
            {shortModel(step.servedBy)}
          </span>
          <span className="shrink-0 font-mono text-meta text-faint tnum">
            {step.ms === undefined ? "" : formatMs(step.ms)}
          </span>
        </div>
        {summary && (
          <p className="truncate pl-6 font-mono text-meta text-muted" title={summary}>
            {summary}
          </p>
        )}
        {step.status === "error" && step.result && (
          <p className="pl-6 text-meta break-words text-danger">{step.result}</p>
        )}
      </div>
      {frameUrl && (
        <button
          type="button"
          className="press media-frame relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-black"
          onClick={() => onZoom(frameUrl)}
        >
          <Picture src={frameUrl} alt="" sizes="112px" className="object-cover" />
          <span className="sr-only">Open the checked frame</span>
        </button>
      )}
    </div>
  );
});
