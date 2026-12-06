import { memo } from "react";
import type { ChatItem } from "@/lib/contract";
import { shortModel } from "../format";
import { IconCheck, IconRefresh, IconUndo, IconX } from "../icons";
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
    if (item.kind === "user" || item.kind === "plan") break;
    if (item.kind === "assistant") return { ticked: length, running: false };
    if (item.kind === "step" && item.step.tool !== "get_timeline") {
      if (item.step.status === "ok") done += 1;
      running = item.step.status === "running";
    }
  }
  return { ticked: Math.min(done, length - 1), running };
}

export function retryText(items: ChatItem[], index: number): string | null {
  for (let at = index - 1; at >= 0; at -= 1) {
    const entry = items[at];
    if (entry?.kind === "user") return entry.text;
  }
  return null;
}

function Plan({ entries, ticked, running }: { entries: string[]; ticked: number; running: boolean }) {
  return (
    <div className="enter rounded-xl p-3 shadow-[inset_0_0_0_1px_var(--color-line-2)]">
      <p className="mb-2 flex items-center justify-between text-caps font-medium text-faint uppercase">
        Plan
        <span className="font-mono tnum normal-case tracking-normal">
          {ticked} of {entries.length}
        </span>
      </p>
      <ol className="flex flex-col gap-1.5">
        {entries.map((entry, index) => {
          const done = index < ticked;
          const current = index === ticked && running;
          return (
            <li key={entry} className="flex gap-2.5">
              <span
                className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] transition-colors duration-(--duration) ${done ? "bg-accent text-accent-ink" : "shadow-[inset_0_0_0_1px_var(--color-line-strong)]"}`}
              >
                {done && <IconCheck size={12} />}
                {current && <StatusIcon status="running" size={12} />}
              </span>
              <span className={done ? "text-muted" : "text-text"}>{entry}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export const Item = memo(function Item({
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
}) {
  switch (item.kind) {
    case "user":
      return (
        <p className="enter ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-pressed px-3.5 py-2 break-words">
          {item.text}
        </p>
      );
    case "assistant":
      return (
        <div className="enter flex max-w-[94%] flex-col gap-1 py-1">
          <p className="leading-[21px] break-words">{item.text}</p>
          <p className="font-mono text-[11px] leading-4 text-faint" title={`Answered by ${item.servedBy}`}>
            {shortModel(item.servedBy)}
          </p>
        </div>
      );
    case "plan":
      return <Plan entries={item.items} ticked={ticked} running={running} />;
    case "step":
      return <StepRow step={item.step} onZoom={onZoom} />;
    case "undone":
      return (
        <p className="enter flex items-center gap-2 px-1 text-meta text-faint">
          <IconUndo size={14} />
          <span className="min-w-0 break-words">Undone: {item.text}</span>
        </p>
      );
    case "error":
      return (
        <div className="enter flex flex-col gap-2 rounded-xl bg-danger/10 px-3 py-2.5">
          <p className="flex gap-2 break-words text-danger">
            <span className="mt-0.5">
              <IconX size={16} />
            </span>
            {item.text}
          </p>
          {retry !== null && (
            <button
              type="button"
              className={`${button("secondary", "xs")} ml-6 self-start`}
              onClick={() => onRetry(retry)}
            >
              <IconRefresh size={14} />
              Try again
            </button>
          )}
        </div>
      );
  }
});
