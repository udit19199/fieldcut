"use client";

import type { ComponentType, ReactNode } from "react";
import { lazy, Suspense } from "react";

export function island<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  Face: (props: P) => ReactNode,
) {
  const Lazy = lazy(load);
  return function Island(props: P) {
    return (
      <Suspense fallback={<Face {...props} />}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}
