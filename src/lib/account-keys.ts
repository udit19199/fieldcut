import { useEffect } from "react";

import { createStore, useStore } from "./store";

export type SavedKey = { provider: "fal" | "opencode"; last4: string; updated_at: string };

export const accountKeys = createStore<SavedKey[] | null>(null);

export async function loadKeys(init?: RequestInit): Promise<void> {
  const res = await fetch("/api/account/keys", init);
  const body = (await res.json()) as { keys?: SavedKey[]; error?: string };
  if (!res.ok) {
    throw new Error(body.error ?? "Could not load your keys.");
  }
  accountKeys.set(body.keys ?? []);
}

export function useFalKey(): boolean | null {
  const keys = useStore(accountKeys);
  useEffect(() => {
    if (accountKeys.get() === null) {
      loadKeys().catch(() => {});
    }
  }, []);
  return keys === null ? null : keys.some((key) => key.provider === "fal");
}
