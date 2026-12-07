"use client";

import type { ReactElement } from "react";

import { island } from "./island";

export interface HintProps {
  label: string;
  shortcut?: string;
  children: ReactElement;
}

export const Hint = island<HintProps>(
  async () => await import("./hint-view"),
  ({ children }) => children,
);
