"use client";

import { Dialog, DialogBackdrop, DialogContent } from "@ui-sdk/react/dialog";
import type { ReactNode } from "react";

export default function DialogView({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose(): void;
  label: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <DialogBackdrop className="fixed inset-0 bg-[rgb(3_3_5/0.78)] transition-opacity duration-(--duration) ease-(--ease-out) data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogContent
        aria-label={label}
        className="pop text-text fixed inset-0 m-auto h-fit max-h-dvh w-fit max-w-[100vw] duration-(--duration) outline-none [--transform-origin:center] data-ending-style:duration-160"
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
