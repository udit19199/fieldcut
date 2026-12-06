"use client";

import { useCallback } from "react";
import type { FilmcraftAssets } from "@/app/filmcraft-assets";
import { createStore, useSubscription } from "../store";

export type Warmth = { state: "idle" | "loading" | "done" | "failed"; loaded: number; total: number };

export const warmth = createStore<Warmth>({ state: "idle", loaded: 0, total: 0 });

let assets: FilmcraftAssets | null = null;

type Connection = { connection?: { saveData?: boolean } };

export function warmEditor() {
  if (
    !assets ||
    warmth.get().state !== "idle" ||
    (navigator as Navigator & Connection).connection?.saveData ||
    document.querySelector("iframe[data-editor]")
  )
    return;
  const { glue, wasm, wasmBytes } = assets;
  warmth.set({ state: "loading", loaded: 0, total: wasmBytes });
  fetch(glue).then((response) => response.arrayBuffer());
  fetch(wasm)
    .then(async (response) => {
      if (!response.ok || !response.body) throw new Error(response.statusText);
      const reader = response.body.getReader();
      let loaded = 0;
      let shown = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.byteLength;
        if (loaded - shown > wasmBytes / 100) {
          shown = loaded;
          warmth.set({ state: "loading", loaded, total: wasmBytes });
        }
      }
      warmth.set({ state: "done", loaded: wasmBytes, total: wasmBytes });
    })
    .catch(() => warmth.set({ state: "failed", loaded: 0, total: wasmBytes }));
}

export function Warmup({ files }: { files: FilmcraftAssets }) {
  useSubscription(
    useCallback(() => {
      assets = files;
      warmth.set((value) => (value.total ? value : { ...value, total: files.wasmBytes }));
      return () => undefined;
    }, [files]),
  );
  return null;
}
