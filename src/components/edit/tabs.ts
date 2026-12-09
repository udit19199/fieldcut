export type Tab = "chat" | "hooks" | "export";

export const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "hooks", label: "Hook Lab" },
  { id: "export", label: "Export" },
];

export const TAB =
  "press text-meta text-muted hover:text-text data-selected:text-text data-selected:after:bg-accent relative flex h-10 items-center px-2.5 after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent";

export const preloadAssistant = async () =>
  await Promise.all([import("./assistant"), import("./hook-lab"), import("./export-status")]);
