"use client";

import { type FormEvent, memo, useEffect, useRef, useState } from "react";
import { CHAT_MODELS } from "@/lib/chat-models";
import type { ChatItem } from "@/lib/contract";
import type { EditSession } from "@/lib/session";
import { ChipMenu, Popover } from "../create/chip-group";
import { shortModel } from "../format";
import { IconCheck, IconKey, IconRefresh, IconSend, IconStop, IconUndo, IconX } from "../icons";
import { Modal } from "../modal";
import { FullPicture } from "../picture";
import { button, chip, field } from "../ui";
import { StatusIcon } from "./status-icon";
import { StepRow } from "./step-row";

const EXAMPLES = [
  "Cut the first 2 seconds",
  "Make it warmer and punchier",
  "Add the title FRESH DRIVE for the first 3 seconds",
  "Speed up the middle shot 2×",
  "Make it vertical for Reels",
  "End on a fade to black",
];

function planState(items: ChatItem[], index: number, length: number): { ticked: number; running: boolean } {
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

function retryText(items: ChatItem[], index: number): string | null {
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

const Item = memo(function Item({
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

function Composer({
  session,
  disabled,
  draft,
}: {
  session: EditSession;
  disabled: boolean;
  draft: string | null;
}) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (draft) setText(draft);
  }, [draft]);
  const busy = session.status === "busy";
  const exporting = session.status === "exporting";
  const ready = text.trim().length > 0 && !disabled && !exporting;

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || disabled || busy || exporting) return;
    session.send(value);
    setText("");
    box.current?.focus();
  }

  return (
    <form onSubmit={submit} className="shrink-0 p-3 pt-0">
      <div className="flex flex-col gap-1 rounded-2xl bg-raised p-1.5 shadow-[inset_0_0_0_1px_var(--color-line-2)] focus-within:shadow-[inset_0_0_0_1px_var(--color-line-strong)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
        <textarea
          ref={box}
          aria-label="Instruction"
          data-prompt
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
          }}
          placeholder={
            disabled
              ? "Open a clip to start"
              : exporting
                ? "Exporting. Send when it finishes…"
                : "Tell the editor what to change…"
          }
          className="field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent px-2 pt-1.5 text-base outline-none placeholder:text-faint disabled:opacity-60 md:text-body"
        />
        <div className="flex items-center gap-1">
          <ChipMenu
            label="Model"
            display={CHAT_MODELS.find((model) => model.id === session.model)?.label ?? session.model}
            options={CHAT_MODELS.map((model) => ({ value: model.id, label: model.label }))}
            value={session.model}
            onChange={session.setModel}
            width="w-52"
          />
          <Popover
            align="end"
            label={session.userKey ? "Own model key saved" : "Use your own model key"}
            triggerClass={`${chip(false)} w-8 justify-center px-0 ${session.userKey ? "text-accent" : ""}`}
            trigger={<IconKey size={16} />}
          >
            {() => (
              <div className="flex w-72 flex-col gap-2 p-2.5">
                <label htmlFor="own-model-key" className="text-label font-medium">
                  Your OpenCode Go key
                </label>
                <input
                  id="own-model-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={session.userKey}
                  onChange={(event) => session.setUserKey(event.target.value)}
                  placeholder="Optional"
                  className={`${field} font-mono`}
                />
                <p className="text-meta text-faint">Saved in this browser. Used instead of the app key.</p>
              </div>
            )}
          </Popover>
          {busy ? (
            <button
              type="button"
              onClick={session.stop}
              aria-label="Stop"
              title="Stop"
              className={`${button("secondary", "sm")} ml-auto w-8 px-0`}
            >
              <IconStop size={14} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={disabled || exporting}
              aria-label="Send"
              title="Send (↵)"
              className={`${button(ready ? "primary" : "secondary", "sm")} ml-auto w-8 px-0`}
            >
              <IconSend size={16} />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export function ChatPanel({
  session,
  hidden,
  opening,
  draft,
}: {
  session: EditSession;
  hidden: boolean;
  opening: string | null;
  draft: string | null;
}) {
  const log = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const disabled = session.clip === null || session.status === "loading";
  const working = session.status === "busy" || session.status === "exporting";
  const { items } = session;
  const signature = items.map((item) => (item.kind === "step" ? item.step.status : item.kind)).join();

  useEffect(() => {
    const element = log.current;
    if (!element || !signature) return;
    element.scrollTo({ top: element.scrollHeight });
  }, [signature]);

  return (
    <div role="tabpanel" hidden={hidden} className={`${hidden ? "hidden" : "flex"} min-h-0 flex-1 flex-col`}>
      <div
        ref={log}
        role="log"
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 [scrollbar-gutter:stable]"
      >
        {items.length === 0 && session.clip === null && !opening && (
          <p className="m-auto text-muted">Open a clip to start editing.</p>
        )}
        {items.length === 0 && session.clip !== null && (
          <div className="mt-auto flex flex-col gap-3 px-1 pb-1">
            <div className="flex flex-col gap-1">
              <p className="text-body font-medium">What should change?</p>
              <p className="text-muted">
                The model plans the edit, runs each editor tool and checks a frame.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={disabled || working}
                  className={`${chip(false)} h-auto min-h-8 py-1.5 text-left`}
                  onClick={() => session.send(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
        {items.map((item, index) => {
          const plan = item.kind === "plan" ? planState(items, index, item.items.length) : null;
          return (
            <Item
              key={item.id}
              item={item}
              ticked={plan?.ticked ?? 0}
              running={plan?.running ?? false}
              retry={item.kind === "error" ? retryText(items, index) : null}
              onZoom={setZoom}
              onRetry={session.send}
            />
          );
        })}
      </div>
      <Composer session={session} disabled={disabled} draft={draft} />
      <Modal open={zoom !== null} onClose={() => setZoom(null)} label="Checked frame">
        {zoom && (
          <figure className="flex flex-col gap-2">
            <FullPicture
              src={zoom}
              alt="Frame the model checked"
              className="h-auto max-h-[84dvh] w-auto max-w-[92vw] rounded-xl"
            />
            <figcaption className="text-center text-meta text-muted">The frame the model checked</figcaption>
          </figure>
        )}
      </Modal>
    </div>
  );
}
