"use client";

import type { ReactElement } from "react";
import { island } from "./island";

export type HintProps = { label: string; shortcut?: string; children: ReactElement };

export const Hint = island<HintProps>(
  () => import("./hint-view"),
  ({ children }) => children,
);
