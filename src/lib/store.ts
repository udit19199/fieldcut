import { useCallback, useSyncExternalStore } from "react";

export interface Store<T> {
  get(): T;
  set(next: T | ((value: T) => T)): void;
  subscribe(listener: () => void): () => void;
  initial: T;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    initial,
    get: () => value,
    set(next) {
      value = typeof next === "function" ? (next as (value: T) => T)(value) : next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.initial);
}

const still = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(
    still,
    () => true,
    () => false,
  );
}

export function useClock(step: number, ticking = true): number {
  const subscribe = useCallback(
    (tick: () => void) => {
      if (!ticking) {
        return () => {};
      }
      const timer = setInterval(tick, step);
      return () => {
        clearInterval(timer);
      };
    },
    [step, ticking],
  );
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / step) * step,
    () => 0,
  );
}
