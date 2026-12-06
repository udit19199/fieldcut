"use client";

import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { HintProps } from "./hint";

export default function HintView({ label, shortcut, children }: HintProps) {
  return (
    <Tooltip type="label" shortcut={shortcut} delay={400}>
      <TooltipTrigger render={children} />
      <TooltipContent
        side="bottom"
        sideOffset={6}
        collisionPadding={8}
        className="pop flex items-center gap-1.5 rounded-md bg-pressed px-2 py-1 text-meta text-text shadow-[var(--shadow-float)] data-instant:transition-none"
      >
        {label}
        {shortcut && <TooltipShortcut aria-hidden="true" className="font-mono text-[11px] text-muted" />}
      </TooltipContent>
    </Tooltip>
  );
}
