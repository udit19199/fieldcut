"use client";

import { island } from "./island";

export interface SegmentedProps {
  label: string;
  value: string;
  options: { value: string; label: string; title?: string }[];
  onChange(value: string): void;
}

export const FACE = "flex h-8 shrink-0 gap-0.5 rounded-md border border-line bg-transparent p-[3px]";
export const ITEM = "press flex items-center rounded-sm border px-2.5 text-meta";
const CHECKED = "border-text bg-text text-bg";
const UNCHECKED = "border-transparent text-muted";

export const Segmented = island<SegmentedProps>(
  async () => await import("./segmented-view"),
  ({ label, value, options }) => (
    <div role="radiogroup" aria-label={label} className={FACE}>
      {options.map((option) => (
        <span key={option.value} className={`${ITEM} ${option.value === value ? CHECKED : UNCHECKED}`}>
          {option.label}
        </span>
      ))}
    </div>
  ),
);
