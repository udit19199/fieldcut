"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import { Hint } from "../hint";
import { IconSidebar } from "../icons";
import { button } from "../ui";
import { PANEL_BUTTON } from "./context-bar";

export default function PanelToggle({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <Hint label="Assistant panel" shortcut="mod+.">
      <Toggle
        pressed={open}
        onPressedChange={onToggle}
        className={`${button("ghost", "sm")} ${PANEL_BUTTON}`}
      >
        <IconSidebar size={16} />
      </Toggle>
    </Hint>
  );
}
