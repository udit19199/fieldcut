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
        className="pop float text-meta text-text flex items-center gap-1.5 rounded-sm px-2 py-1 data-instant:transition-none"
      >
        {label}
        {shortcut && <TooltipShortcut aria-hidden="true" className="text-meta text-muted" />}
      </TooltipContent>
    </Tooltip>
  );
}
