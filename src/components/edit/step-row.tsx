import type { AgentStep } from "@/lib/contract";
import { formatMs, shortModel, summarizeArgs } from "../format";
import { Picture } from "../picture";
import { StatusIcon } from "./status-icon";

export function StepRow({ step, onZoom }: { step: AgentStep; onZoom(url: string): void }) {
  const summary = summarizeArgs(step.args);
  const { frameUrl } = step;
  return (
    <div className="enter card flex gap-3 rounded-xl px-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex h-5 items-center gap-2">
          <StatusIcon status={step.status} />
          <span className="truncate font-mono text-label">{step.tool}</span>
          <span className="ml-auto shrink-0 font-mono text-meta text-faint tnum">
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
        <p
          className="truncate pl-6 font-mono text-[11px] leading-4 text-faint"
          title={`Answered by ${step.servedBy}`}
        >
          {shortModel(step.servedBy)}
        </p>
      </div>
      {frameUrl && (
        <button
          type="button"
          className="press media-frame relative aspect-video w-[72px] shrink-0 self-center overflow-hidden rounded-md bg-black"
          onClick={() => onZoom(frameUrl)}
        >
          <Picture src={frameUrl} alt="" sizes="72px" className="object-cover" />
          <span className="sr-only">Open the checked frame</span>
        </button>
      )}
    </div>
  );
}
