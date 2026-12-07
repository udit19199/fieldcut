"use client";

import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import type { ReactNode } from "react";

const NONE: File[] = [];

export function Files({
  accept,
  onFiles,
  className,
  children,
}: {
  accept: string;
  onFiles(files: File[]): void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <FileInput
      accept={accept}
      multiple
      value={NONE}
      onValueChange={(_, details) => {
        onFiles(details.added);
      }}
      onReject={(rejected) => {
        onFiles(rejected.map((entry) => entry.file));
      }}
      className={className}
    >
      {children}
    </FileInput>
  );
}

export function DropBox({
  label,
  className,
  children,
}: {
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <FileInputDropzone
      className={`has-[:focus-visible]:outline-accent relative has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${className}`}
    >
      <FileInputTrigger className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none">
        <span className="sr-only">{label}</span>
      </FileInputTrigger>
      {children}
    </FileInputDropzone>
  );
}

export { FileInputDropzone as PageDrop, FileInputTrigger as PickFiles };
