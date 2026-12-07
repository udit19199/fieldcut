"use client";

import { useShortcut } from "@ui-sdk/react/shortcuts";
import { lazy, Suspense } from "react";

import { createStore, useStore } from "@/lib/store";

import { focusPrompt, promptField } from "./commands";

const CommandPalette = lazy(async () => await import("./command-palette"));

const menu = createStore({ open: false, session: 0 });

function show(open: boolean) {
  menu.set((value) => ({ open, session: open && !value.open ? value.session + 1 : value.session }));
}

export const openCommandMenu = () => {
  show(true);
};

export function CommandMenu() {
  const { open, session } = useStore(menu);
  useShortcut("mod+k", () => {
    show(!menu.get().open);
  });
  useShortcut("/", focusPrompt, { when: () => promptField() !== null });

  if (session === 0) {
    return null;
  }
  return (
    <Suspense fallback={null}>
      <CommandPalette key={session} open={open} onOpenChange={show} />
    </Suspense>
  );
}
