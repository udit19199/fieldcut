"use client";

import type { ReactNode } from "react";
import { island } from "../island";
import { chip } from "../ui";

export type Option<T> = { value: T; label: string; hint?: string; group?: string };

export type ChipMenuProps<T extends string | number> = {
  label: string;
  icon?: ReactNode;
  display: string;
  options: Option<T>[];
  value: T;
  onChange(value: T): void;
  width?: string;
};

export type ChipPopoverProps = {
  label: string;
  title: string;
  trigger: ReactNode;
  triggerClass: string;
  side?: "top" | "bottom";
  align?: "start" | "end";
  open?: boolean;
  onOpenChange?(open: boolean): void;
  children: ReactNode;
};

const LazyMenu = island(
  () => import("./chip-menu"),
  ({ label, display, icon }: ChipMenuProps<string | number>) => (
    <button type="button" aria-label={`${label}: ${display}`} className={chip(false)}>
      {icon}
      {display}
    </button>
  ),
);

export function ChipMenu<T extends string | number>(props: ChipMenuProps<T>) {
  return <LazyMenu {...props} />;
}

export const ChipPopover = island(
  () => import("./chip-popover"),
  ({ label, trigger, triggerClass }: ChipPopoverProps) => (
    <button type="button" aria-label={label} className={triggerClass}>
      {trigger}
    </button>
  ),
);
