"use client";

import { Toggle } from "@ui-sdk/react/toggle";

import { Hint } from "@/components/ui/hint";
import { IconSidebar } from "@/components/ui/icons";

import { button } from "../ui";
import { PANEL_BUTTON } from "./context-bar";

export default function PanelToggle({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <Hint label="Assistant panel" shortcut="mod+.">
      <Toggle
        pressed={open}
        data-command="panel"
        onPressedChange={onToggle}
        className={`${button("secondary", "sm")} ${PANEL_BUTTON}`}
      >
        <IconSidebar />
      </Toggle>
    </Hint>
  );
}
