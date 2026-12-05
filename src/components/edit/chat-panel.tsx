"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { CHAT_MODELS } from "@/lib/chat-models";
import type { AgentStep, ChatItem } from "@/lib/contract";
import type { EditSession } from "@/lib/session";
import { modelLabel, summarizeArgs } from "../format";
import { IconCheck, IconKey, IconSend, IconStop, IconUndo, IconX } from "../icons";
import { Modal } from "../modal";
import { Picture } from "../picture";
import { button, chip, field } from "../ui";

const EXAMPLES = [
  "Cut the first 2 seconds",
  "Make it warmer and punchier",
  "Add the title FRESH DRIVE for the first 3 seconds",
  "Speed up the middle shot 2×",
  "Make it vertical for Reels",
  "End on a fade to black",
];

function StatusMark({ status }: { status: AgentStep["status"] }) {
  if (status === "running")
    return <span role="img" aria-label="running" className="spinner size-3.5 text-muted" />;
  if (status === "ok") {
    return (
      <span role="img" aria-label="ok" className="text-muted">
        <IconCheck size={16} />
      </span>
    );
  }
  return (
    <span role="img" aria-label="error" className="text-danger">
      <IconX size={16} />
    </span>
  );
}

function StepRow({ step, onZoom }: { step: AgentStep; onZoom(url: string): void }) {
  const summary = summarizeArgs(step.args);
  const { frameUrl } = step;
  return (
    <div className="card flex gap-3 rounded-2xl p-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <StatusMark status={step.status} />
          <span className="truncate font-mono text-[13px]">{step.tool}</span>
          {step.ms !== undefined && (
            <span className="ml-auto shrink-0 font-mono text-xs text-faint tabular-nums">{step.ms} ms</span>
          )}
        </div>
        {summary && (
          <p className="truncate font-mono text-xs text-muted" title={summary}>
            {summary}
          </p>
        )}
        {step.status === "error" && step.result && (
          <p className="text-xs break-words text-danger">{step.result}</p>
        )}
        <p className="text-[11px] text-faint">{modelLabel(step.model)}</p>
      </div>
      {frameUrl && (
        <button
          type="button"
          className="press media-frame hit size-14 shrink-0 self-center overflow-hidden rounded-md bg-black"
          onClick={() => onZoom(frameUrl)}
        >
          <Picture src={frameUrl} alt="" className="size-full object-cover" />
          <span className="sr-only">Enlarge frame</span>
        </button>
      )}
    </div>
  );
}

function Item({ item, onZoom }: { item: ChatItem; onZoom(url: string): void }) {
  switch (item.kind) {
    case "user":
      return (
        <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-raised px-3.5 py-2.5 text-sm break-words">
          {item.text}
        </p>
      );
    case "assistant":
      return (
        <div className="flex max-w-[92%] flex-col gap-1">
          <p className="text-sm leading-relaxed break-words">{item.text}</p>
          <p className="text-[11px] text-faint">{modelLabel(item.model)}</p>
        </div>
      );
    case "plan":
      return (
        <div className="rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
          <p className="mb-2 text-xs font-medium tracking-[0.08em] text-faint uppercase">Plan</p>
          <ol className="flex flex-col gap-1.5">
            {item.items.map((entry, index) => (
              <li key={entry} className="flex gap-2.5 text-sm">
                <span className="w-4 shrink-0 text-right font-mono text-xs leading-5 text-faint tabular-nums">
                  {index + 1}
                </span>
                <span>{entry}</span>
              </li>
            ))}
          </ol>
        </div>
      );
    case "step":
      return <StepRow step={item.step} onZoom={onZoom} />;
    case "error":
      return (
        <p className="rounded-2xl bg-danger/10 px-3.5 py-2.5 text-sm break-words text-danger">{item.text}</p>
      );
  }
}

function Composer({ session, disabled }: { session: EditSession; disabled: boolean }) {
  const [text, setText] = useState("");
  const [keyOpen, setKeyOpen] = useState(false);
  const busy = session.status === "busy";

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || disabled || busy) return;
    session.send(value);
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 border-t border-line p-3">
      <fieldset className="flex min-w-0 rounded-full bg-surface p-0.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
        <legend className="sr-only">Model</legend>
        {CHAT_MODELS.map((model) => (
          <button
            key={model.id}
            type="button"
            aria-pressed={session.model === model.id}
            onClick={() => session.setModel(model.id)}
            className={`press h-7 flex-auto rounded-full px-2 text-xs whitespace-nowrap font-medium ${session.model === model.id ? "bg-hover text-text" : "text-muted hover:text-text"}`}
          >
            {model.label}
          </button>
        ))}
      </fieldset>
      {keyOpen && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="own-model-key" className="text-xs text-muted">
            Your OpenCode Go key (optional)
          </label>
          <input
            id="own-model-key"
            type="password"
            autoComplete="off"
            value={session.userKey}
            onChange={(event) => session.setUserKey(event.target.value)}
            className={`${field} py-2 font-mono`}
          />
        </div>
      )}
      <textarea
        aria-label="Instruction"
        rows={2}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={disabled ? "Load a clip to start" : "Tell the editor what to change"}
        className={`${field} resize-none disabled:opacity-50`}
      />
      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={session.undo}
          className={button("ghost", "sm")}
        >
          <IconUndo size={16} />
          Undo
        </button>
        <button
          type="button"
          aria-expanded={keyOpen}
          aria-label="Own model key"
          title="Own model key"
          onClick={() => setKeyOpen(!keyOpen)}
          className={`press hit mr-auto ml-1 flex size-9 items-center justify-center rounded-full ${keyOpen || session.userKey ? "text-text" : "text-faint hover:text-text"}`}
        >
          <IconKey size={18} />
        </button>
        {busy ? (
          <button type="button" onClick={session.stop} className={button("secondary", "sm")}>
            <IconStop size={16} />
            Stop
          </button>
        ) : (
          <button type="submit" disabled={disabled || !text.trim()} className={button("primary", "sm")}>
            <IconSend size={16} />
            Send
          </button>
        )}
      </div>
    </form>
  );
}

export function ChatPanel({ session, hidden }: { session: EditSession; hidden: boolean }) {
  const log = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const disabled = session.clip === null || session.status === "loading" || session.status === "exporting";
  const count = session.items.length;

  useEffect(() => {
    if (count > 0) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [count]);

  return (
    <div hidden={hidden} className={`${hidden ? "hidden" : "flex"} min-h-0 flex-1 flex-col`}>
      <div
        ref={log}
        role="log"
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
      >
        {count === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs font-medium tracking-[0.08em] text-faint uppercase">Try an instruction</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={disabled || session.status === "busy"}
                  className={`${chip(false)} h-auto min-h-9 py-1.5 text-left`}
                  onClick={() => session.send(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        ) : (
          session.items.map((item) => <Item key={item.id} item={item} onZoom={setZoom} />)
        )}
      </div>
      <Composer session={session} disabled={disabled} />
      <Modal open={zoom !== null} onClose={() => setZoom(null)} label="Frame">
        {zoom && (
          <Picture src={zoom} alt="Frame from the edit" className="max-h-[88dvh] max-w-[92vw] rounded-2xl" />
        )}
      </Modal>
    </div>
  );
}
