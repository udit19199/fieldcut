import { useSyncExternalStore } from "react";

const still = () => () => undefined;

export function useHydrated(): boolean {
  return useSyncExternalStore(
    still,
    () => true,
    () => false,
  );
}
