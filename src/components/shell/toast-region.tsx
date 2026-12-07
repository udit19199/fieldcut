"use client";

import { Toast, ToastAction, ToastRegion, ToastTitle, toast } from "@ui-sdk/react/toast";
import Link from "next/link";

import { IconCheck, IconX } from "@/components/ui/icons";

import type { ToastInput } from "./toasts";

export function show({ text, tone, action }: ToastInput) {
  const href = action && "href" in action ? action.href : undefined;
  toast[tone === "ok" ? "success" : "error"](text, {
    duration: 4000,
    data: href,
    action: action && {
      label: action.label,
      onAction: () => {
        "run" in action ? action.run() : undefined;
      },
    },
  });
}

const ACTION =
  "press flex h-7 shrink-0 items-center rounded-sm border border-line px-2 text-meta font-medium text-text hover:border-line-strong hover:bg-hover";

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
        const href = typeof item.data === "string" ? item.data : undefined;
        return (
          <Toast className="toast float text-meta flex items-center gap-2.5 rounded-lg py-2.5 pr-2.5 pl-3.5">
            <span className={`self-start pt-0.5 ${item.type === "error" ? "text-danger" : "text-success"}`}>
              {item.type === "error" ? <IconX /> : <IconCheck />}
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
