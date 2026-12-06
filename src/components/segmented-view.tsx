"use client";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { FACE, ITEM, type SegmentedProps } from "./segmented";

export default function SegmentedView({ label, value, options, onChange }: SegmentedProps) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      className={`${FACE} relative isolate`}
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md bg-pressed shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-[left,width] duration-(--duration) ease-(--ease-out)" />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          title={option.title}
          className={`${ITEM} outline-offset-0 hover:text-text data-checked:text-text`}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
