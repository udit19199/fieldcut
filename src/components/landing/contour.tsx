"use client";

import { useEffect, useRef } from "react";

const CELL = 8;
export const REGION = { x: 40, y: 15, r: 8 };

interface Props {
  seed: number;
  edited?: boolean;
  step?: number;
  view?: { x: number; y: number; w: number; h: number };
  className?: string;
}

const FULL = { x: 0, y: 0, w: 64, h: 36 };

function height(x: number, y: number, seed: number) {
  let sum = Math.sin(x * 0.09 + seed) * 0.25 + Math.cos(y * 0.13 - seed) * 0.25;
  for (let i = 1; i <= 3; i++) {
    const cx = 32 + Math.sin(seed * i * 2.3) * 18;
    const cy = 18 + Math.cos(seed * i * 1.7) * 10;
    sum += Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 110);
  }
  return sum;
}

export function Contour({ seed, edited, step = 1, view = FULL, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, w, h } = view;

  useEffect(() => {
    const paint = ref.current?.getContext("2d");
    if (!paint) {
      return;
    }
    paint.clearRect(0, 0, (w / step) * CELL, (h / step) * CELL);
    for (let row = 0; row < h / step; row++) {
      for (let col = 0; col < w / step; col++) {
        const px = x + col * step;
        const py = y + row * step;
        const distance = Math.hypot(px - REGION.x, py - REGION.y);
        const changed = edited && distance < REGION.r;
        const level = changed ? distance * 0.32 : height(px, py, seed) * (step > 1 ? 1.4 : 3.2);
        const line = level - Math.floor(level) < (changed ? 0.45 : 0.24);
        paint.fillStyle = changed
          ? line
            ? "#d1fe17"
            : "#2b3308"
          : line
            ? `rgb(255 255 255 / ${Math.min(0.9, (step > 1 ? 0.5 : 0.2) + Math.abs(level) * 0.16)})`
            : "#101010";
        paint.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }, [seed, edited, step, x, y, w, h]);

  return <canvas ref={ref} width={(w / step) * CELL} height={(h / step) * CELL} className={className} />;
}
