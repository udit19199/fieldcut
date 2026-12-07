import { useState } from "react";

export function useFlip(order: string) {
  const [seen] = useState(() => new Map<string, { top: number; order: string }>());

  return (key: string) => (node: HTMLElement | null) => {
    if (!node) {
      return;
    }
    const top = node.offsetTop;
    const before = seen.get(key);
    seen.set(key, { top, order });
    if (!before || before.order === order || before.top === top) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    node.animate([{ transform: `translateY(${before.top - top}px)` }, { transform: "none" }], {
      duration: 360,
      easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    });
  };
}
