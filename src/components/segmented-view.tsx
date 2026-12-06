"use client";

import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { FACE, ITEM, type SegmentedProps } from "./segmented";

export default function SegmentedView({ label, value, options, onChange }: SegmentedProps) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      className={FACE}
    >
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          title={option.title}
          className={`${ITEM} border-transparent text-muted outline-offset-0 hover:text-text data-checked:border-line data-checked:bg-hover data-checked:text-text`}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
