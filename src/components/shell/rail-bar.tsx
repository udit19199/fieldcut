"use client";

import { Toolbar, ToolbarButton, ToolbarLink } from "@ui-sdk/react/toolbar";
import { useSyncExternalStore } from "react";

import { openCommandMenu } from "./command-menu";
import { IntentLink } from "./intent-link";
import type { RailEntry } from "./rail";
import { BAR, EntryContent } from "./rail";

const desk = typeof window === "undefined" ? null : window.matchMedia("(min-width: 768px)");
const subscribe = (listener: () => void) => {
  desk?.addEventListener("change", listener);
  return () => desk?.removeEventListener("change", listener);
};

export default function RailBar({ entries }: { entries: RailEntry[] }) {
  const vertical = useSyncExternalStore(
    subscribe,
    () => desk?.matches ?? false,
    () => false,
  );
  return (
    <Toolbar aria-label="Pages" orientation={vertical ? "vertical" : "horizontal"} className={BAR}>
      {entries.map((entry) =>
        entry.href ? (
          <ToolbarLink
            key={entry.key}
            render={<IntentLink href={entry.href} />}
            aria-current={entry.current ? "page" : undefined}
            className={entry.className}
          >
            <EntryContent entry={entry} />
          </ToolbarLink>
        ) : (
          <ToolbarButton
            key={entry.key}
            onClick={openCommandMenu}
            aria-keyshortcuts="Meta+K Control+K"
            className={entry.className}
          >
            <EntryContent entry={entry} />
          </ToolbarButton>
        ),
      )}
    </Toolbar>
  );
}
