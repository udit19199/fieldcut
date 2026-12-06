import { useCallback } from "react";
import { createStore, useSubscription } from "../store";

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
  useSubscription(
    useCallback(() => {
      commandSources.set((all) => ({ ...all, [source]: commands }));
      return () => commandSources.set(({ [source]: _, ...rest }) => rest);
    }, [source, commands]),
  );
}

export function promptField(): HTMLTextAreaElement | null {
  const prompt = document.querySelector<HTMLTextAreaElement>("[data-prompt]:not(:disabled)");
  return prompt && prompt.offsetParent !== null ? prompt : null;
}

export function focusPrompt(): boolean {
  const prompt = promptField();
  prompt?.focus();
  return prompt !== null;
}
