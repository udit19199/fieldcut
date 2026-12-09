"use client";

import { useRef, useState } from "react";

import { button } from ".";
import { IconCheck } from "./icons";

export function CopyLine({ name, text }: { name: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(false);
    }, 1500);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-meta text-muted">{name}</span>
      <div className="border-line bg-bg flex min-h-9 items-center gap-1 rounded-md border pr-1 pl-2.5">
        <code className="text-tag text-soft min-w-0 flex-1 break-all py-2">{text}</code>
        <button
          type="button"
          onClick={copy}
          className={`${button("secondary", "xs")} w-[60px]`}
          aria-label={`Copy the ${name} line`}
        >
          {copied ? <IconCheck /> : "Copy"}
        </button>
      </div>
    </div>
  );
}
