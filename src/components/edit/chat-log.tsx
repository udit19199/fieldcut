"use client";

import type { Virtualizer } from "@ui-sdk/core";
import { createStickToBottom, createVirtualizer } from "@ui-sdk/core";
import type { ReactNode } from "react";
import { memo, useCallback, useRef, useState, useSyncExternalStore } from "react";

import type { ChatItem } from "@/lib/contract";

import { Item, planState, retryText } from "./chat-item";

const ESTIMATE: Record<ChatItem["kind"], number> = {
  user: 48,
  assistant: 72,
  plan: 112,
  step: 64,
  undone: 28,
  error: 88,
};

const Row = memo(
  ({
    index,
    start,
    virtual,
    children,
  }: {
    index: number;
    start: number;
    virtual: Virtualizer;
    children: ReactNode;
  }) => {
    const measure = useCallback(
      (el: HTMLDivElement | null) => (el ? virtual.measure(index, el) : undefined),
      [index, virtual],
    );
    return (
      <div
        ref={measure}
        className="absolute inset-x-0 top-0 flex flex-col pb-2"
        style={{ transform: `translateY(${start}px)` }}
      >
        {children}
      </div>
    );
  },
);

export function ChatLog({
  items,
  onZoom,
  onRetry,
  busy,
  children,
}: {
  items: ChatItem[];
  onZoom(url: string): void;
  onRetry(text: string): void;
  busy: boolean;
  children: ReactNode;
}) {
  const list = useRef(items);
  list.current = items;
  const scroller = useRef<HTMLDivElement | null>(null);
  const [virtual] = useState(() =>
    createVirtualizer({
      count: () => list.current.length,
      key: (index) => list.current[index]?.id ?? String(index),
      estimate: (index) => ESTIMATE[list.current[index]?.kind ?? "step"],
      overscan: 6,
    }),
  );
  const [stick] = useState(() => createStickToBottom());
  const rows = useSyncExternalStore(virtual.subscribe, virtual.items, virtual.items);
  const follow = useSyncExternalStore(stick.subscribe, stick.get, stick.get);

  const connect = useCallback(
    (element: HTMLDivElement) => {
      scroller.current = element;
      const stop = [virtual.connect(element), stick.connect(element)];
      return () => {
        for (const cleanup of stop) {
          cleanup();
        }
      };
    },
    [virtual, stick],
  );

  const count = items.length;
  const refresh = useCallback(
    (node: HTMLDivElement | null) => {
      if (node && count > 0) {
        virtual.refresh();
      }
    },
    [count, virtual],
  );

  const running = items.some((item) => item.kind === "step" && item.step.status === "running");

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={connect}
        role="log"
        aria-label="Edit log"
        aria-busy={running}
        tabIndex={-1}
        className="flex min-h-0 flex-1 [scrollbar-gutter:stable] flex-col overflow-y-auto p-3 outline-offset-[-2px]"
      >
        {children}
        {items.length > 0 && (
          <div ref={refresh} className="relative shrink-0" style={{ height: virtual.size() }}>
            {rows.map((row) => {
              const item = items[row.index];
              if (!item) {
                return null;
              }
              const plan = item.kind === "plan" ? planState(items, row.index, item.items.length) : null;
              return (
                <Row key={row.key} index={row.index} start={row.start} virtual={virtual}>
                  <Item
                    item={item}
                    ticked={plan?.ticked ?? 0}
                    running={plan?.running ?? false}
                    retry={item.kind === "error" ? retryText(items, row.index) : null}
                    onZoom={onZoom}
                    onRetry={onRetry}
                  />
                </Row>
              );
            })}
          </div>
        )}
        {busy && <span aria-hidden="true" className="caret shrink-0 py-1" />}
      </div>
      {!follow.following && !follow.atBottom && (
        <button
          type="button"
          onClick={() => {
            stick.scrollToBottom({ behavior: "smooth" });
            scroller.current?.focus({ preventScroll: true });
          }}
          className={`press float fade-in text-meta absolute bottom-3 left-1/2 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-md px-2.5 ${follow.unseen ? "text-text" : "text-muted"}`}
        >
          {follow.unseen && <span aria-hidden="true" className="bg-text size-1.5 rounded-full" />}
          {follow.unseen ? "New steps below" : "Jump to latest"}
        </button>
      )}
    </div>
  );
}
