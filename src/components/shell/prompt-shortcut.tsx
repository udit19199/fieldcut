"use client";

import { useShortcut } from "@ui-sdk/react/shortcuts";

function promptField(): HTMLTextAreaElement | null {
  const prompt = document.querySelector<HTMLTextAreaElement>("[data-prompt]:not(:disabled)");
  return prompt && prompt.offsetParent !== null ? prompt : null;
}

export function PromptShortcut() {
  useShortcut(
    "/",
    () => {
      const prompt = promptField();
      if (!prompt) {
        return false;
      }
      prompt.focus();
      return true;
    },
    { when: () => promptField() !== null },
  );
  return null;
}
