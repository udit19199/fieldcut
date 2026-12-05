import { useLayoutEffect, useRef } from "react";

export function useFlip(order: string) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  const last = useRef(order);

  useLayoutEffect(() => {
    const moved = last.current !== order;
    last.current = order;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [key, node] of nodes.current) {
      const top = node.offsetTop;
      const before = tops.current.get(key);
      tops.current.set(key, top);
      if (!moved || still || before === undefined || before === top) continue;
      node.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
        duration: 360,
        easing: "cubic-bezier(0.32, 0.72, 0, 1)",
      });
    }
  });

  return (key: string) => (node: HTMLElement | null) => {
    if (node) nodes.current.set(key, node);
    else nodes.current.delete(key);
  };
}
