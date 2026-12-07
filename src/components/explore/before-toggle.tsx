"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import { useRef } from "react";
import type { BeforeToggleProps } from "./gallery-grid";
import { TOGGLE, toggleState } from "./gallery-grid";

const TAP_MS = 250;

export default function BeforeToggle({ shown, pinned, onPinned, onHolding }: BeforeToggleProps) {
  const pressed = useRef(0);
  return (
    <Toggle
      pressed={pinned}
      onPressedChange={(next, details) => {
        if (details.event?.type === "click" && Date.now() - pressed.current > TAP_MS && pressed.current > 0) {
          details.cancel();
        } else {
          onPinned(next);
        }
        pressed.current = 0;
      }}
      title="Hold to see the source clip, or tap to keep it on"
      onPointerDown={() => {
        pressed.current = Date.now();
        onHolding(true);
      }}
      onPointerUp={() => {
        onHolding(false);
      }}
      onPointerCancel={() => {
        pressed.current = 0;
        onHolding(false);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          pressed.current = 0;
        }
        onHolding(false);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      className={`${TOGGLE} ${toggleState(shown)}`}
    >
      {shown ? "Showing before" : "See before"}
    </Toggle>
  );
}
