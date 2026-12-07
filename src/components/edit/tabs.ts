export type Tab = "chat" | "hooks" | "export";

export const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "hooks", label: "Hook Lab" },
  { id: "export", label: "Export" },
];

export const preloadAssistant = async () =>
  await Promise.all([import("./assistant"), import("./hook-lab"), import("./export-status")]);
