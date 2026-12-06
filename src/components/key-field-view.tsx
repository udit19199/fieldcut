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
        className="flex h-10 items-center rounded-md border border-line bg-raised pr-1 hover:border-line-strong has-focus-visible:outline-2 has-focus-visible:outline-accent"
      >
        <PasswordInputControl
          placeholder={placeholder}
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-field text-text outline-none placeholder:text-faint md:text-body"
        />
        <PasswordInputToggle
          aria-label="Show the key"
          className="press h-7 shrink-0 rounded-sm px-2 text-meta font-medium text-muted hover:bg-hover hover:text-text data-visible:text-text"
        >
          {(state) => (state.visible ? "Hide" : "Show")}
        </PasswordInputToggle>
      </PasswordInput>
      <FieldDescription className="text-tag text-muted">{description}</FieldDescription>
    </Field>
  );
}
