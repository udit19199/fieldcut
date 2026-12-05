"use client";

import { type ReactNode, useState } from "react";

export function DropZone({
  accept,
  onFiles,
  className,
  overClassName = "",
  children,
}: {
  accept: string;
  onFiles(files: File[]): void;
  className: string;
  overClassName?: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`${className} ${over ? overClassName : ""} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onFiles(Array.from(event.dataTransfer.files));
      }}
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
