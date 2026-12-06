"use client";

import { lazy, Suspense } from "react";
import { createStore, useStore } from "../store";

export type ToastInput = {
  text: string;
  tone: "ok" | "error";
  action?: { label: string; href: string } | { label: string; run(): void };
};

const used = createStore(false);
const Region = lazy(() => import("./toast-region"));

export function toast(item: ToastInput) {
  used.set(true);
  import("./toast-region").then(({ show }) => show(item));
}

export function Toaster() {
  if (!useStore(used)) return null;
  return (
    <Suspense fallback={null}>
      <Region />
    </Suspense>
  );
}
