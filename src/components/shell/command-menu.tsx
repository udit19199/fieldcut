"use client";

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useIdlePreload } from "../island";
import { focusPrompt } from "./commands";

const CommandPalette = lazy(() => import("./command-palette"));

const preloadShell = () =>
  Promise.all([import("./command-palette"), import("./toast-region"), import("../dialog-view")]);

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export const openCommandMenu = () => window.dispatchEvent(new Event("fieldcut:commands"));

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const warm = useCallback(() => preloadShell().then(() => setUsed(true)), []);
  useIdlePreload(warm);

  useEffect(() => {
    const show = (next: boolean) => {
      setUsed(true);
      setOpen(next);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setUsed(true);
        setOpen((value) => !value);
      } else if (event.key === "/" && !typing(event.target) && !event.metaKey && !event.ctrlKey) {
        if (focusPrompt()) event.preventDefault();
      }
    };
    const onOpen = () => show(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("fieldcut:commands", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("fieldcut:commands", onOpen);
    };
  }, []);

  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </Suspense>
  );
}
