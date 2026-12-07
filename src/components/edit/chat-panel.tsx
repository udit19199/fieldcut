"use client";

import { type FormEvent, memo, type RefObject, useCallback, useRef, useState } from "react";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL } from "@/lib/chat-models";
import type { EditSession } from "@/lib/session";
import { ChipPopover } from "../create/chip-group";
import { Hint } from "../hint";
import { IconKey, IconSend, IconStop } from "../icons";
import { KeyField } from "../key-field";
import { Modal } from "../modal";
import { FullPicture } from "../picture";
import { Segmented } from "../segmented";
import { button, chip } from "../ui";
import { ChatLog } from "./chat-log";

const EXAMPLES = [
  "Cut the first 2 seconds",
  "Make it warmer and punchier",
  "Add the title FRESH DRIVE for the first 3 seconds",
  "Speed up the middle shot 2×",
  "Make it vertical for Reels",
  "End on a fade to black",
];

const MODEL_OPTIONS = CHAT_MODELS.map((model) => ({
  value: model.id,
  label: model.label.split(" ")[0] ?? model.label,
  title: model.label,
}));

function ModelName({ model, session }: { model: EditSession["model"]; session: RefObject<EditSession> }) {
  const [text, setText] = useState(model);
  const change = useCallback(
    (value: string) => {
      setText(value);
      session.current.setModel(value.trim() || DEFAULT_CHAT_MODEL);
    },
    [session],
  );
  return (
    <input
      aria-label="Model"
      value={text}
      onChange={(event) => change(event.target.value)}
      placeholder={DEFAULT_CHAT_MODEL}
      spellCheck={false}
      autoComplete="off"
      className="h-8 w-36 shrink-0 rounded-md border border-line bg-surface px-2.5 text-meta text-text outline-none placeholder:text-faint hover:border-line-strong focus-visible:outline-2 focus-visible:outline-accent"
    />
  );
}

const ModelTools = memo(function ModelTools({
  model,
  userKey,
  session,
}: {
  model: EditSession["model"];
  userKey: string;
  session: RefObject<EditSession>;
}) {
  const setModel = useCallback(
    (next: string) => {
      const choice = CHAT_MODELS.find((entry) => entry.id === next);
      if (choice) session.current.setModel(choice.id);
    },
    [session],
  );
  const setUserKey = useCallback(
    (next: string) => {
      session.current.setUserKey(next);
      if (!next && !CHAT_MODELS.some((entry) => entry.id === session.current.model)) {
        session.current.setModel(DEFAULT_CHAT_MODEL);
      }
    },
    [session],
  );
  return (
    <>
      {userKey ? (
        <ModelName model={model} session={session} />
      ) : (
        <Segmented label="Model" value={model} options={MODEL_OPTIONS} onChange={setModel} />
      )}
      <ChipPopover
        align="end"
        label={userKey ? "Own model key saved" : "Use your own model key"}
        title="OpenCode Go key"
        triggerClass={`${chip(userKey !== "")} w-8 justify-center px-0`}
        trigger={<IconKey />}
      >
        <KeyField
          label="Your OpenCode Go key"
          placeholder="Optional"
          description="Saved in this browser. Used instead of the app key."
          value={userKey}
          onChange={setUserKey}
        />
      </ChipPopover>
    </>
  );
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
  const [text, setText] = useState(draft ?? "");
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(session);
  latest.current = session;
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
      <div className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-1.5 hover:border-line-strong has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-accent">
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
          className="field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent px-2 pt-1.5 text-field outline-none placeholder:text-faint disabled:opacity-60 md:text-body"
        />
        <div className="flex items-center gap-1">
          <ModelTools model={session.model} userKey={session.userKey} session={latest} />
          {busy ? (
            <Hint label="Stop">
              <button
                type="button"
                onClick={session.stop}
                className={`${button("secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconStop />
              </button>
            </Hint>
          ) : (
            <Hint label="Send" shortcut="enter">
              <button
                type="submit"
                disabled={disabled || exporting}
                className={`${button(ready ? "primary" : "secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconSend />
              </button>
            </Hint>
          )}
        </div>
      </div>
    </form>
  );
}

export function ChatPanel({
  session,
  opening,
  draft,
}: {
  session: EditSession;
  opening: string | null;
  draft: string | null;
}) {
  const [zoom, setZoom] = useState<string | null>(null);
  const disabled = session.clip === null || session.status === "loading";
  const working = session.status === "busy" || session.status === "exporting";
  const { items } = session;

  return (
    <>
      <ChatLog items={items} onZoom={setZoom} onRetry={session.send}>
        {items.length === 0 && session.clip === null && !opening && (
          <p className="m-auto text-meta text-muted">Open a clip to start editing.</p>
        )}
        {items.length === 0 && session.clip !== null && (
          <div className="mt-auto flex flex-col gap-3 pb-1">
            <p className="text-body font-medium">What should change?</p>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={disabled || working}
                  className={`${chip(false)} h-auto min-h-8 max-w-full shrink py-1.5 text-left text-soft`}
                  onClick={() => session.send(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
      </ChatLog>
      <Composer key={draft} session={session} disabled={disabled} draft={draft} />
      <Modal open={zoom !== null} onClose={() => setZoom(null)} label="Checked frame">
        {zoom && (
          <FullPicture
            src={zoom}
            alt="Frame the model checked"
            className="h-auto max-h-[84dvh] w-auto max-w-[92vw] rounded-lg border border-line"
          />
        )}
      </Modal>
    </>
  );
}
