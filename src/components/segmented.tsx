"use client";

import { island } from "./island";

export type SegmentedProps = {
  label: string;
  value: string;
  options: { value: string; label: string; title?: string }[];
  onChange(value: string): void;
};

export const FACE =
  "flex h-8 shrink-0 rounded-lg bg-surface p-0.5 shadow-[inset_0_0_0_1px_var(--color-line)]";
export const ITEM = "press h-7 rounded-md px-2.5 text-meta font-medium text-muted";

export const Segmented = island<SegmentedProps>(
  () => import("./segmented-view"),
  ({ label, value, options }) => (
    <div role="radiogroup" aria-label={label} className={FACE}>
      {options.map((option) => (
        <span
          key={option.value}
          className={`${ITEM} flex items-center ${option.value === value ? "bg-pressed text-text shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : ""}`}
        >
          {option.label}
        </span>
      ))}
    </div>
  ),
);
