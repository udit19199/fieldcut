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
          className={`${ITEM} border-transparent bg-raised text-muted outline-offset-0 data-unchecked:hover:text-text data-checked:border-text data-checked:bg-text data-checked:text-bg`}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
