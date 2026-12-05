"use client";

import { type DragEvent, type ReactNode, useState } from "react";

export function DropZone({
  accept,
  onFiles,
  className,
  overClassName = "",
  clickable = true,
  children,
}: {
  accept: string;
  onFiles(files: File[]): void;
  className: string;
  overClassName?: string;
  clickable?: boolean;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const handlers = {
    onDragOver(event: DragEvent) {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave(event: DragEvent) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop(event: DragEvent) {
      event.preventDefault();
      event.stopPropagation();
      setOver(false);
      onFiles(Array.from(event.dataTransfer.files));
    },
  };
  const classes = `${className} ${over ? overClassName : ""}`;
  if (!clickable) {
    return (
      <div className={classes} {...handlers}>
        {children}
      </div>
    );
  }
  return (
    <label
      className={`${classes} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}
      {...handlers}
    >
      <input
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      {children}
    </label>
  );
}
