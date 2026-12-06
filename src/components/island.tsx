"use client";

import { type ComponentType, lazy, type ReactNode, Suspense, useEffect } from "react";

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
  useEffect(() => {
    if (!ready) return;
    const id = requestIdleCallback(() => load(), { timeout: 5000 });
    return () => cancelIdleCallback(id);
  }, [load, ready]);
}
