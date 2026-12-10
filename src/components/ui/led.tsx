import type { ReactNode } from "react";

export type LedState = "live" | "done" | "waiting" | "failed";

export function Led({ state, children }: { state: LedState; children?: ReactNode }) {
  return (
    <span className="legend flex shrink-0 items-center gap-1.5">
      <span aria-hidden="true" data-state={state} className="led" />
      {children}
    </span>
  );
}
