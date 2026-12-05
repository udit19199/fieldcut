"use client";

import { type PointerEvent, useEffect, useState } from "react";

const STORE_KEY = "fieldcut.panel";
const MIN = 340;
const MAX = 560;

export function usePanel() {
  const [open, setOpen] = useState(true);
  const [width, setWidth] = useState(392);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as { open?: boolean; width?: number };
      if (typeof saved.width === "number") setWidth(saved.width);
      if (typeof saved.open === "boolean") setOpen(saved.open);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ open, width }));
    } catch {
      return;
    }
  }, [open, width]);

  return { open, setOpen, width, setWidth: (next: number) => setWidth(Math.min(MAX, Math.max(MIN, next))) };
}

export function ResizeHandle({ width, onResize }: { width: number; onResize(width: number): void }) {
  const [dragging, setDragging] = useState(false);

  function down(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!dragging) return;
    onResize(window.innerWidth - event.clientX);
  }

  return (
    <button
      type="button"
      aria-label={`Resize the assistant panel, ${width} pixels wide`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => setDragging(false)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") onResize(width + 16);
        if (event.key === "ArrowRight") onResize(width - 16);
      }}
      className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize touch-none xl:block"
    >
      <span
        className={`absolute inset-y-0 left-1.5 w-px ${dragging ? "bg-accent" : "bg-transparent group-hover:bg-line-strong"}`}
      />
    </button>
  );
}
