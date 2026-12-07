"use client";

import type { FilmcraftAssets } from "@/lib/server/filmcraft-assets";
import { createStore } from "@/lib/store";

export interface Warmth {
  state: "idle" | "loading" | "done" | "failed";
  loaded: number;
  total: number;
}

const assets: FilmcraftAssets = JSON.parse(String(process.env.FILMCRAFT_ASSETS));

export const warmth = createStore<Warmth>({ state: "idle", loaded: 0, total: assets.wasmBytes });

declare global {
  interface Navigator {
    connection?: { saveData?: boolean };
  }
}

export function warmEditor() {
  if (
    warmth.get().state !== "idle" ||
    navigator.connection?.saveData ||
    document.querySelector("iframe[data-editor]")
  ) {
    return;
  }
  const { glue, wasm, wasmBytes } = assets;
  warmth.set({ state: "loading", loaded: 0, total: wasmBytes });
  fetch(glue).then(async (response) => await response.arrayBuffer());
  fetch(wasm)
    .then(async (response) => {
      if (!response.ok || !response.body) {
        throw new Error(response.statusText);
      }
      const reader = response.body.getReader();
      let loaded = 0;
      let shown = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        loaded += value.byteLength;
        if (loaded - shown > wasmBytes / 100) {
          shown = loaded;
          warmth.set({ state: "loading", loaded, total: wasmBytes });
        }
      }
      warmth.set({ state: "done", loaded: wasmBytes, total: wasmBytes });
    })
    .catch(() => {
      warmth.set({ state: "failed", loaded: 0, total: wasmBytes });
    });
}
