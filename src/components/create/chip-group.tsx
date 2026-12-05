import type { ReactNode } from "react";
import { chip, label } from "../ui";

export function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className={`${label} mb-2.5`}>{title}</legend>
      {children}
    </fieldset>
  );
}

function AspectGlyph({ aspect }: { aspect: string }) {
  const [w = 0, h = 0] = aspect.split(":").map(Number);
  if (!w || !h) return null;
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 rounded-[2px] border border-current"
      style={{ aspectRatio: `${w} / ${h}` }}
    />
  );
}

export function ChipGroup<T extends string | number>({
  title,
  options,
  value,
  onChange,
  format,
  glyph = false,
}: {
  title: string;
  options: T[];
  value: T;
  onChange(value: T): void;
  format?(value: T): string;
  glyph?: boolean;
}) {
  return (
    <Field title={title}>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            className={chip(option === value)}
            onClick={() => onChange(option)}
          >
            {glyph && <AspectGlyph aspect={String(option)} />}
            {format ? format(option) : option}
          </button>
        ))}
      </div>
    </Field>
  );
}
