"use client";

import { island } from "./island";

export type KeyFieldProps = {
  label: string;
  description: string;
  placeholder: string;
  value: string;
  onChange(value: string): void;
};

export const KeyField = island<KeyFieldProps>(
  () => import("./key-field-view"),
  () => <div aria-hidden="true" className="h-[106px] w-72" />,
);
