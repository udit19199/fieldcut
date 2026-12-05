"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import type { FilmcraftAssets } from "@/app/filmcraft-assets";
import { createStore } from "../store";

export type Warmth = { state: "idle" | "loading" | "done" | "failed"; loaded: number; total: number };

export const warmth = createStore<Warmth>({ state: "idle", loaded: 0, total: 0 });

let assets: FilmcraftAssets | null = null;

function warmEditor(priority: RequestPriority) {
  if (!assets || warmth.get().state !== "idle" || document.querySelector("iframe[data-editor]")) return;
  const { glue, wasm, wasmBytes } = assets;
  warmth.set({ state: "loading", loaded: 0, total: wasmBytes });
  fetch(glue, { priority }).then((response) => response.arrayBuffer());
  fetch(wasm, { priority })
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

type Connection = { connection?: { saveData?: boolean } };

export function Warmup({ files }: { files: FilmcraftAssets }) {
  const pathname = usePathname();
  useEffect(() => {
    assets = files;
    if (warmth.get().total === 0) warmth.set((value) => ({ ...value, total: files.wasmBytes }));
    if (pathname.startsWith("/edit") || (navigator as Navigator & Connection).connection?.saveData) return;
    let idle = 0;
    const schedule = () => {
      idle = requestIdleCallback(() => warmEditor("low"), { timeout: 3000 });
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      cancelIdleCallback(idle);
    };
  }, [files, pathname]);
  return null;
}
