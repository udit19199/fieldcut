"use client";

import { usePathname } from "next/navigation";

const INPUT = "aside[aria-label='Assistant'] textarea";
const TAB = "aside[aria-label='Assistant'] [role='tab'][aria-selected='true']";

function visible(element: HTMLElement): boolean {
  return element.offsetParent !== null && !(element instanceof HTMLTextAreaElement && element.disabled);
}

export function SkipLink() {
  const edit = usePathname() === "/edit";
  return (
    <button
      type="button"
      onClick={() => {
        if (!edit) {
          document.querySelector<HTMLElement>("#content")?.focus();
          return;
        }
        [INPUT, TAB]
          .flatMap((query) => [...document.querySelectorAll<HTMLElement>(query)])
          .find(visible)
          ?.focus();
      }}
      className="press bg-accent text-accent-ink fixed top-3 left-3 z-[60] -translate-y-20 rounded-md px-3 py-2 font-medium focus:translate-y-0"
    >
      {edit ? "Skip to assistant" : "Skip to content"}
    </button>
  );
}
