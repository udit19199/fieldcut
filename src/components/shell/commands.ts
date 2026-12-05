import { useEffect } from "react";
import { createStore } from "../store";

export type Command = {
  id: string;
  label: string;
  group: string;
  keys?: string;
  href?: string;
  run?(): void;
};

export const commandSources = createStore<Record<string, Command[]>>({});

export function useCommands(source: string, commands: Command[]) {
  useEffect(() => {
    commandSources.set((all) => ({ ...all, [source]: commands }));
    return () =>
      commandSources.set((all) => {
        const { [source]: _, ...rest } = all;
        return rest;
      });
  }, [source, commands]);
}

export function focusPrompt(): boolean {
  const prompt = document.querySelector<HTMLTextAreaElement>("[data-prompt]:not(:disabled)");
  if (!prompt || prompt.offsetParent === null) return false;
  prompt.focus();
  return true;
}
