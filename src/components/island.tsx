"use client";

import { type ComponentType, lazy, type ReactNode, Suspense, useCallback } from "react";
import { useSubscription } from "./store";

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

export function useIdlePreload(load: () => unknown, ready = true) {
  useSubscription(
    useCallback(() => {
      if (!ready) return () => undefined;
      const id = requestIdleCallback(() => load(), { timeout: 5000 });
      return () => cancelIdleCallback(id);
    }, [load, ready]),
  );
}
