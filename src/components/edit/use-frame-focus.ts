import type { SyntheticEvent } from "react";

export function holdFrameFocus(event: SyntheticEvent<HTMLIFrameElement>) {
  const win = event.currentTarget.contentWindow;
  if (!win) {
    return;
  }
  const { prototype } = win.HTMLElement;
  const { focus } = prototype;
  prototype.focus = () => {};
  win.document.addEventListener(
    "pointerdown",
    () => {
      prototype.focus = focus;
    },
    { capture: true, once: true },
  );
}
