"use client";

import { lazy, type ReactNode, Suspense, useRef, useState } from "react";

const DialogView = lazy(() => import("./dialog-view"));

export function Modal({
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
  const [used, setUsed] = useState(open);
  const kept = useRef({ label, children });
  if (open) kept.current = { label, children };
  if (open && !used) setUsed(true);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <DialogView open={open} onClose={onClose} label={kept.current.label}>
        {kept.current.children}
      </DialogView>
    </Suspense>
  );
}
