"use client";

import { type FormEvent, memo, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { CHAT_MODELS } from "@/lib/chat-models";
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
  const setUserKey = useCallback((next: string) => session.current.setUserKey(next), [session]);
  return (
    <>
      <Segmented label="Model" value={model} options={MODEL_OPTIONS} onChange={setModel} />
      <ChipPopover
        align="end"
        label={userKey ? "Own model key saved" : "Use your own model key"}
        title="OpenCode Go key"
        triggerClass={`${chip(false)} w-8 justify-center px-0 ${userKey ? "text-accent" : ""}`}
        trigger={<IconKey size={16} />}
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
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(session);
  latest.current = session;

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
      <div className="flex flex-col gap-1 rounded-2xl bg-raised p-1.5 shadow-[inset_0_0_0_1px_var(--color-line-2)] has-[textarea:focus]:shadow-[inset_0_0_0_1px_var(--color-line-strong)] has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-accent">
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
          <ModelTools model={session.model} userKey={session.userKey} session={latest} />
          {busy ? (
            <Hint label="Stop">
              <button
                type="button"
                onClick={session.stop}
                className={`${button("secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconStop size={14} />
              </button>
            </Hint>
          ) : (
            <Hint label="Send" shortcut="enter">
              <button
                type="submit"
                disabled={disabled || exporting}
                className={`${button(ready ? "primary" : "secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconSend size={16} />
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
      </ChatLog>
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
    </>
  );
}
