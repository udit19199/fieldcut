"use client";

import { usePathname } from "next/navigation";

const INPUT = "aside[aria-label='Assistant'] textarea";
const TAB = "aside[aria-label='Assistant'] [role='tab'][aria-selected='true']";

function visible(element: HTMLElement): boolean {
  return element.offsetParent !== null && !(element instanceof HTMLTextAreaElement && element.disabled);
}

export function SkipLink() {
  if (usePathname() !== "/edit") return null;
  return (
    <button
      type="button"
      onClick={() =>
        [INPUT, TAB]
          .flatMap((query) => [...document.querySelectorAll<HTMLElement>(query)])
          .find(visible)
          ?.focus()
      }
      className="press fixed top-3 left-3 z-[60] -translate-y-20 rounded-lg bg-accent px-3 py-2 text-label font-semibold text-accent-ink focus:translate-y-0"
    >
      Skip to assistant
    </button>
  );
}
