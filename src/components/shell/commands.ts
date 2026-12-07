export interface Command {
  id: string;
  label: string;
  group: string;
  keys?: string;
  href?: string;
  run?(): void;
}

function press(name: string, frames = 0) {
  const target = document.querySelector<HTMLElement>(`[data-command="${name}"]`);
  if (target) {
    target.click();
  } else if (frames > 0) {
    requestAnimationFrame(() => {
      press(name, frames - 1);
    });
  }
}

export const PAGE_COMMANDS: Record<string, Command[]> = {
  "/edit": [
    {
      id: "edit-panel",
      label: "Show or hide the assistant panel",
      group: "Editor",
      keys: "⌘ .",
      run: () => {
        press("panel");
      },
    },
    {
      id: "edit-chat",
      label: "Chat with the editor",
      group: "Editor",
      run: () => {
        press("tab-chat");
      },
    },
    {
      id: "edit-hooks",
      label: "Cut 3 hooks for this clip",
      group: "Editor",
      run: () => {
        press("tab-hooks", 120);
        press("cut-hooks", 120);
      },
    },
    {
      id: "edit-export",
      label: "Export MP4",
      group: "Editor",
      run: () => {
        press("export");
      },
    },
    {
      id: "edit-undo",
      label: "Undo the last edit",
      group: "Editor",
      run: () => {
        press("undo");
      },
    },
  ],
};

export function promptField(): HTMLTextAreaElement | null {
  const prompt = document.querySelector<HTMLTextAreaElement>("[data-prompt]:not(:disabled)");
  return prompt && prompt.offsetParent !== null ? prompt : null;
}

export function focusPrompt(): boolean {
  const prompt = promptField();
  prompt?.focus();
  return prompt !== null;
}
