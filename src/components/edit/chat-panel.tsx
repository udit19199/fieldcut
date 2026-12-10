"use client";

import type { RefObject, SyntheticEvent } from "react";
import { memo, useCallback, useRef, useState } from "react";

import { Hint } from "@/components/ui/hint";
import { IconKey, IconSend, IconStop } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";
import { FullPicture } from "@/components/ui/picture";
import { Segmented } from "@/components/ui/segmented";
import type { SavedKey } from "@/lib/account-keys";
import { accountKeys, useAccountKeys } from "@/lib/account-keys";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL } from "@/lib/chat-models";
import type { EditSession } from "@/lib/session";

import { ChipPopover } from "../create/chip-group";
import { KeyRow, PROVIDERS } from "../settings/settings-view";
import { button, chip } from "../ui";
import { ChatLog } from "./chat-log";

const EXAMPLES = [
  "Cut the first 2 seconds",
  "Make it warmer and punchier",
  "Add the title FRESH DRIVE",
  "Make it vertical for Reels",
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
      onChange={(event) => {
        change(event.target.value);
      }}
      placeholder="Model id"
      spellCheck={false}
      autoComplete="off"
      className="border-line bg-surface text-meta text-text placeholder:text-placeholder hover:border-line-strong focus-visible:outline-accent h-8 w-36 shrink-0 rounded-md border px-2.5 outline-none focus-visible:outline-2"
    />
  );
}

const ModelTools = memo(
  ({ model, session }: { model: EditSession["model"]; session: RefObject<EditSession> }) => {
    const saved = useAccountKeys()?.find((key) => key.provider === "opencode");
    const setModel = useCallback(
      (next: string) => {
        const choice = CHAT_MODELS.find((entry) => entry.id === next);
        if (choice) {
          session.current.setModel(choice.id);
        }
      },
      [session],
    );
    const put = useCallback(
      (next: SavedKey[]) => {
        accountKeys.set(next);
        if (
          !next.some((key) => key.provider === "opencode") &&
          !CHAT_MODELS.some((entry) => entry.id === session.current.model)
        ) {
          session.current.setModel(DEFAULT_CHAT_MODEL);
        }
      },
      [session],
    );
    return (
      <>
        {saved ? (
          <ModelName model={model} session={session} />
        ) : (
          <Segmented label="Model" value={model} options={MODEL_OPTIONS} onChange={setModel} />
        )}
        <ChipPopover
          align="end"
          label={saved ? "Own model key saved" : "Use your own model key"}
          title="OpenCode Go key"
          triggerClass={`${chip(saved !== undefined)} w-8 justify-center px-0`}
          trigger={<IconKey />}
        >
          <ul className="w-[26rem] p-1">
            {PROVIDERS.filter((entry) => entry.provider === "opencode").map((entry) => (
              <KeyRow key={entry.provider} {...entry} saved={saved} put={put} className="" />
            ))}
          </ul>
        </ChipPopover>
      </>
    );
  },
);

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

  function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || disabled || busy || exporting) {
      return;
    }
    session.send(value);
    setText("");
    box.current?.focus();
  }

  return (
    <div className="shrink-0 p-3 pt-0">
      <div className="border-line bg-surface hover:border-line-strong has-[textarea:focus-visible]:outline-line-strong flex flex-col gap-1 rounded-media border p-1.5 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2">
        <textarea
          ref={box}
          aria-label="Instruction"
          data-prompt
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(event) => {
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              submit(event);
            }
          }}
          placeholder={
            disabled
              ? "Open a clip to start"
              : exporting
                ? "Exporting. Send when it finishes…"
                : "Tell the editor what to change…"
          }
          className="text-field placeholder:text-placeholder md:text-[14px] md:leading-[22px] field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent px-2 pt-1.5 outline-none disabled:opacity-60"
        />
        <div className="flex items-center gap-1">
          <ModelTools model={session.model} session={latest} />
          {busy ? (
            <Hint label="Stop">
              <button
                type="button"
                aria-label="Stop"
                onClick={session.stop}
                className={`${button("secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconStop />
              </button>
            </Hint>
          ) : (
            <Hint label="Send" shortcut="enter">
              <button
                type="button"
                aria-label="Send"
                onClick={submit}
                disabled={disabled || exporting}
                className={`${button(ready ? "primary" : "secondary", "sm")} ml-auto w-8 px-0`}
              >
                <IconSend />
              </button>
            </Hint>
          )}
        </div>
      </div>
    </div>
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
      <ChatLog items={items} onZoom={setZoom} onRetry={session.send} busy={session.status === "busy"}>
        {items.length === 0 && session.clip === null && !opening && (
          <p className="text-meta text-muted m-auto">Open a clip to start editing.</p>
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
                  className={`${chip(false)} text-soft h-auto min-h-8 max-w-full shrink py-1.5 text-left`}
                  onClick={async () => await session.send(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
      </ChatLog>
      <Composer key={draft} session={session} disabled={disabled} draft={draft} />
      <Modal
        open={zoom !== null}
        onClose={() => {
          setZoom(null);
        }}
        label="Checked frame"
      >
        {zoom && (
          <FullPicture
            src={zoom}
            alt="Frame the model checked"
            className="border-line h-auto max-h-[84dvh] w-auto max-w-[92vw] rounded-lg border"
          />
        )}
      </Modal>
    </>
  );
}
