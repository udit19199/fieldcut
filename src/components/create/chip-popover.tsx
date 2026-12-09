"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";

import type { ChipPopoverProps } from "./chip-group";

export default function ChipPopoverView({
  label,
  title,
  trigger,
  triggerClass,
  side = "top",
  align = "start",
  open,
  onOpenChange,
  children,
}: ChipPopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger aria-label={label} className={triggerClass}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        aria-label={title}
        side={side}
        align={align}
        sideOffset={8}
        collisionPadding={12}
        className="pop float rounded-md p-3"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
