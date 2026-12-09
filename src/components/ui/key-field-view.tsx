"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";

import type { KeyFieldProps } from "./key-field";

export default function KeyFieldView({ label, description, placeholder, value, onChange }: KeyFieldProps) {
  return (
    <Field className="flex w-72 flex-col gap-2">
      <FieldLabel className="text-meta font-medium">{label}</FieldLabel>
      <PasswordInput
        value={value}
        onValueChange={onChange}
        autoComplete="off"
        className="border-line bg-raised hover:border-line-strong has-focus-visible:outline-accent flex h-10 items-center rounded-md border pr-1 has-focus-visible:outline-2"
      >
        <PasswordInputControl
          placeholder={placeholder}
          spellCheck={false}
          className="text-field text-text placeholder:text-placeholder md:text-body h-full min-w-0 flex-1 bg-transparent px-3 outline-none"
        />
        <PasswordInputToggle
          aria-label="Show the key"
          className="press text-meta text-muted hover:bg-hover hover:text-text data-visible:text-text h-7 shrink-0 rounded-sm px-2 font-medium"
        >
          {(state) => (state.visible ? "Hide" : "Show")}
        </PasswordInputToggle>
      </PasswordInput>
      <FieldDescription className="text-tag text-muted">{description}</FieldDescription>
    </Field>
  );
}
