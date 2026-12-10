export type Tab = "chat" | "hooks" | "export";

export const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "hooks", label: "Hook Lab" },
  { id: "export", label: "Export" },
];

export const TAB =
  "press text-meta text-muted hover:text-text data-selected:text-text relative flex h-10 items-center px-2.5";

export const INDICATOR =
  "bg-accent pointer-events-none absolute bottom-0 left-0 h-0.5 w-[calc(var(--active-tab-width)-20px)] translate-x-[calc(var(--active-tab-left)+10px)] rounded-full transition-transform duration-180 ease-(--ease-detent) not-data-visible:opacity-0 data-[activation-direction=none]:transition-none motion-reduce:transition-none";

export const preloadAssistant = async () =>
  await Promise.all([import("./assistant"), import("./hook-lab"), import("./export-status")]);
