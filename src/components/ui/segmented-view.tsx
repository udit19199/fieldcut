"use client";

import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import type { SegmentedProps } from "./segmented";
import { FACE, ITEM } from "./segmented";

export default function SegmentedView({ label, value, options, onChange }: SegmentedProps) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      className={FACE}
    >
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          title={option.title}
          className={`${ITEM} text-muted hover:text-text data-checked:border-line-strong data-checked:bg-hover data-checked:text-text border-transparent outline-offset-0`}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
