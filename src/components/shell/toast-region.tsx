"use client";

import { Toast, ToastAction, ToastRegion, ToastTitle, toast } from "@ui-sdk/react/toast";
import Link from "next/link";
import { IconCheck, IconX } from "../icons";
import type { ToastInput } from "./toasts";

type Extra = { href?: string };

export function show({ text, tone, action }: ToastInput) {
  const href = action && "href" in action ? action.href : undefined;
  toast[tone === "ok" ? "success" : "error"](text, {
    duration: 4000,
    data: { href } satisfies Extra,
    action: action && {
      label: action.label,
      onAction: () => ("run" in action ? action.run() : undefined),
    },
  });
}

const ACTION = "press shrink-0 rounded-md px-2 py-1 text-label font-medium text-text hover:bg-pressed";

export default function Region() {
  return (
    <ToastRegion
      side="top"
      align="end"
      maxVisible={3}
      aria-label="Notifications"
      className="toasts fixed top-[calc(12px+env(safe-area-inset-top))] right-4 left-auto m-0 w-[min(360px,calc(100vw-32px))] overflow-visible border-0 bg-transparent p-0 md:top-14 md:right-6"
    >
      {(item) => {
        const { href } = (item.data ?? {}) as Extra;
        return (
          <Toast className="toast float flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-label">
            <span className={`self-start pt-0.5 ${item.type === "error" ? "text-danger" : "text-text"}`}>
              {item.type === "error" ? <IconX size={16} /> : <IconCheck size={16} />}
            </span>
            <ToastTitle className="line-clamp-3 min-w-0 flex-1 break-words" />
            {item.action && (
              <ToastAction className={ACTION} render={href ? <Link href={href} /> : undefined} />
            )}
          </Toast>
        );
      }}
    </ToastRegion>
  );
}
