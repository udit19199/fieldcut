import { type RefObject, useEffect } from "react";

export function useFrameFocus(frameRef: RefObject<HTMLIFrameElement | null>, src: string | null) {
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !src) return;
    let engaged = false;
    const release = () => {
      if (!engaged && document.activeElement === frame) frame.blur();
    };
    const attach = () => {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) return;
      doc.addEventListener(
        "pointerdown",
        () => {
          engaged = true;
        },
        { capture: true, once: true },
      );
      doc.addEventListener("focusin", () => setTimeout(release));
      win.addEventListener("focus", () => setTimeout(release));
      release();
    };
    frame.addEventListener("load", attach);
    return () => frame.removeEventListener("load", attach);
  }, [frameRef, src]);
}
