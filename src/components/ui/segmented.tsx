"use client";

import { island } from "./island";

export interface SegmentedProps {
  label: string;
  value: string;
  options: { value: string; label: string; title?: string }[];
  onChange(value: string): void;
}

export const FACE = "well flex h-8 shrink-0 gap-0.5 rounded-md border border-line-soft bg-bg p-[3px]";
export const ITEM = "key flex items-center rounded-[3px] border px-2.5 text-meta";
const CHECKED = "border-text bg-text text-bg";
const UNCHECKED = "border-transparent bg-raised text-muted";

export const Segmented = island<SegmentedProps>(
  async () => await import("./segmented-view"),
  ({ value, options }) => (
    <div aria-hidden="true" className={FACE}>
      {options.map((option) => (
        <span
          key={option.value}
          data-checked={option.value === value ? "" : undefined}
          className={`${ITEM} ${option.value === value ? CHECKED : UNCHECKED}`}
        >
          {option.label}
        </span>
      ))}
    </div>
  ),
);
