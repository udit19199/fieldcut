"use client";

import { island } from "./island";

export type SegmentedProps = {
  label: string;
  value: string;
  options: { value: string; label: string; title?: string }[];
  onChange(value: string): void;
};

export const FACE = "flex h-8 shrink-0 gap-0.5 rounded-md border border-line bg-surface p-[3px]";
export const ITEM =
  "press flex items-center rounded-sm border border-transparent px-2.5 text-meta text-muted";
export const CHECKED = "border-line bg-hover text-text";

export const Segmented = island<SegmentedProps>(
  () => import("./segmented-view"),
  ({ label, value, options }) => (
    <div role="radiogroup" aria-label={label} className={FACE}>
      {options.map((option) => (
        <span key={option.value} className={`${ITEM} ${option.value === value ? CHECKED : ""}`}>
          {option.label}
        </span>
      ))}
    </div>
  ),
);
