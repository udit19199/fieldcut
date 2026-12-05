"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useState } from "react";
import { IconCheck, IconX } from "../icons";
import { createStore, useStore } from "../store";

type Toast = {
  id: string;
  text: string;
  tone: "ok" | "error";
  action?: { label: string; href: string } | { label: string; run(): void };
};

const toasts = createStore<Toast[]>([]);

export function toast(item: Omit<Toast, "id">) {
  toasts.set((list) => [...list.slice(-2), { ...item, id: crypto.randomUUID() }]);
}

function dismiss(id: string) {
  toasts.set((list) => list.filter((item) => item.id !== id));
}

function ToastRow({ item, depth, paused }: { item: Toast; depth: number; paused: boolean }) {
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismiss(item.id), 4000);
    return () => clearTimeout(timer);
  }, [item.id, paused]);
  const { action } = item;
  return (
    <li
      role="status"
      className="float pointer-events-auto absolute top-0 right-0 flex w-[min(360px,calc(100vw-32px))] origin-top items-center gap-2.5 rounded-xl px-3.5 py-3 text-label transition-[transform,translate,opacity] duration-[400ms] ease-(--ease-out) [transform:translateY(calc(var(--depth)*12px))_scale(calc(1-var(--depth)*0.05))] starting:-translate-y-full starting:opacity-0 group-hover/toasts:[transform:translateY(calc(var(--depth)*72px))]"
      style={{ "--depth": depth, zIndex: 10 - depth } as CSSProperties}
    >
      <span className={`self-start pt-0.5 ${item.tone === "ok" ? "text-text" : "text-danger"}`}>
        {item.tone === "ok" ? <IconCheck size={16} /> : <IconX size={16} />}
      </span>
      <span className="line-clamp-3 min-w-0 flex-1 break-words">{item.text}</span>
      {action &&
        ("href" in action ? (
          <Link
            href={action.href}
            onClick={() => dismiss(item.id)}
            className="press rounded-md px-2 py-1 font-medium text-text hover:bg-pressed"
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              action.run();
              dismiss(item.id);
            }}
            className="press rounded-md px-2 py-1 font-medium text-text hover:bg-pressed"
          >
            {action.label}
          </button>
        ))}
    </li>
  );
}

export function Toaster() {
  const list = useStore(toasts);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return (
    <ol
      aria-label="Notifications"
      className="group/toasts pointer-events-none fixed top-[calc(12px+env(safe-area-inset-top))] right-4 z-50 md:top-14 md:right-6"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      {list.map((item, index) => (
        <ToastRow key={item.id} item={item} depth={list.length - 1 - index} paused={paused} />
      ))}
    </ol>
  );
}
