import { useSyncExternalStore } from "react";

import type { KeyView } from "./server/vault";
import { createStore } from "./store";

export type SavedKey = KeyView;

export const accountKeys = createStore<SavedKey[] | null>(null);

let loading = false;

function subscribe(listener: () => void) {
  if (accountKeys.get() === null && !loading) {
    loading = true;
    fetch("/api/account/keys")
      .then((res) => (res.ok ? (res.json() as Promise<{ keys?: SavedKey[] }>) : null))
      .then((body) => body && accountKeys.set(body.keys ?? []))
      .catch(() => {})
      .finally(() => {
        loading = false;
      });
  }
  return accountKeys.subscribe(listener);
}

export const useAccountKeys = (): SavedKey[] | null =>
  useSyncExternalStore(subscribe, accountKeys.get, () => null);

export function useFalKey(): boolean | null {
  const keys = useAccountKeys();
  return keys === null ? null : keys.some((key) => key.provider === "fal");
}
