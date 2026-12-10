type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "sm" | "xs";

const VARIANTS: Record<Variant, string> = {
  primary:
    "border-transparent bg-accent text-accent-ink hover:bg-accent/90 disabled:border-line disabled:bg-raised disabled:text-text disabled:hover:bg-raised",
  secondary: "border-line bg-raised text-text hover:border-line-strong hover:bg-hover",
  ghost: "travel border-transparent text-muted hover:bg-hover hover:text-text",
};

const SIZES: Record<Size, string> = {
  md: "h-10 px-4",
  sm: "h-8 px-3",
  xs: "h-7 px-2.5",
};

export function button(variant: Variant = "secondary", size: Size = "md"): string {
  return `${variant === "ghost" ? "" : "key"} inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-md border text-meta font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]}`;
}

export function chip(selected: boolean): string {
  const state = selected
    ? "border-line-strong bg-hover text-text"
    : "border-line bg-raised text-muted hover:border-line-strong hover:text-text";
  return `key inline-flex h-8 shrink-0 select-none items-center gap-1.5 rounded-sm border px-2.5 text-meta disabled:cursor-not-allowed disabled:opacity-40 ${state}`;
}

export const field =
  "well w-full rounded-media border border-line-soft bg-surface px-3 py-2.5 text-field text-text placeholder:text-placeholder hover:border-line-strong focus-visible:outline-offset-0 md:text-body";

export const kbd =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-line bg-raised px-1 font-mono text-tag text-muted shadow-(--shadow-key)";

export const heading = "legend flex items-center gap-3 after:h-px after:flex-1 after:bg-line-soft";

export const FRAME =
  "well media-frame relative block aspect-video w-full overflow-hidden rounded-media bg-raised";

export function tag(strong = false): string {
  const tone = strong ? "border-transparent bg-text text-bg" : "border-line bg-bg/85 text-soft";
  return `inline-flex h-5 items-center rounded-sm border px-1.5 text-tag tnum ${tone}`;
}
