import { memo } from "react";

import { IconCheck, IconUndo, IconX } from "@/components/ui/icons";
import type { ChatItem } from "@/lib/contract";
import { shortModel } from "@/lib/format";

import { button } from "../ui";
import { StatusIcon } from "./status-icon";
import { StepRow } from "./step-row";

export function planState(
  items: ChatItem[],
  index: number,
  length: number,
): { ticked: number; running: boolean } {
  let done = 0;
  let running = false;
  for (const item of items.slice(index + 1)) {
    if (item.kind === "user" || item.kind === "plan") {
      break;
    }
    if (item.kind === "assistant") {
      return { ticked: length, running: false };
    }
    if (item.kind === "step" && item.step.tool !== "get_timeline") {
      if (item.step.status === "ok") {
        done += 1;
      }
      running = item.step.status === "running";
    }
  }
  return { ticked: Math.min(done, length - 1), running };
}

export function retryText(items: ChatItem[], index: number): string | null {
  for (let at = index - 1; at >= 0; at -= 1) {
    const entry = items[at];
    if (entry?.kind === "user") {
      return entry.text;
    }
  }
  return null;
}

function Plan({ entries, ticked, running }: { entries: string[]; ticked: number; running: boolean }) {
  return (
    <div className="enter border-line rounded-md border p-3">
      <p className="text-tag text-muted mb-2 flex items-center justify-between">
        Plan
        <span className="tnum">
          {ticked}/{entries.length}
        </span>
      </p>
      <ol className="flex flex-col gap-1.5">
        {entries.map((entry, index) => {
          const done = index < ticked;
          const current = index === ticked && running;
          return (
            <li key={entry} className="text-meta flex gap-2.5">
              <span className="text-tag text-muted tnum flex h-[18px] w-5 shrink-0 items-center">
                {done ? (
                  <IconCheck />
                ) : current ? (
                  <StatusIcon status="running" />
                ) : (
                  String(index + 1).padStart(2, "0")
                )}
              </span>
              <span className={done ? "text-muted" : "text-text"}>{entry}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export const Item = memo(
  ({
    item,
    ticked,
    running,
    retry,
    onZoom,
    onRetry,
  }: {
    item: ChatItem;
    ticked: number;
    running: boolean;
    retry: string | null;
    onZoom(url: string): void;
    onRetry(text: string): void;
  }) => {
    switch (item.kind) {
      case "user": {
        return (
          <p className="enter border-line bg-raised ml-auto max-w-[85%] rounded-md border px-3 py-2 break-words">
            {item.text}
          </p>
        );
      }
      case "assistant": {
        return (
          <div className="enter flex max-w-[94%] flex-col gap-1.5 py-1">
            <p className="break-words">{item.text}</p>
            <p className="text-tag text-muted" title={`Answered by ${item.servedBy}`}>
              {shortModel(item.servedBy)}
            </p>
          </div>
        );
      }
      case "plan": {
        return <Plan entries={item.items} ticked={ticked} running={running} />;
      }
      case "step": {
        return <StepRow step={item.step} onZoom={onZoom} />;
      }
      case "undone": {
        return (
          <p className="enter text-meta text-muted flex items-center gap-2">
            <IconUndo />
            <span className="min-w-0 break-words">Undone: {item.text}</span>
          </p>
        );
      }
      case "error": {
        return (
          <div className="enter border-danger/40 flex flex-col gap-2 rounded-md border px-3 py-2.5">
            <p className="text-meta text-danger flex gap-2 break-words">
              <span className="mt-px">
                <IconX />
              </span>
              {item.text}
            </p>
            {retry !== null && (
              <button
                type="button"
                className={`${button("secondary", "xs")} ml-6 self-start`}
                onClick={() => {
                  onRetry(retry);
                }}
              >
                Try again
              </button>
            )}
          </div>
        );
      }
    }
  },
);
