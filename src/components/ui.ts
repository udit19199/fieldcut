type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "sm";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:brightness-110",
  secondary: "bg-raised text-text shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover",
  ghost: "text-muted hover:bg-raised hover:text-text",
};

const SIZES: Record<Size, string> = {
  md: "h-11 px-5 text-sm",
  sm: "h-9 px-3.5 text-[13px]",
};

export function button(variant: Variant = "secondary", size: Size = "md"): string {
  return `press inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-xl font-medium disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]}`;
}

export function chip(selected: boolean): string {
  const state = selected
    ? "bg-accent/15 text-text shadow-[inset_0_0_0_1px_var(--color-accent)]"
    : "bg-raised text-muted shadow-[inset_0_0_0_1px_var(--color-line)] hover:text-text";
  return `press inline-flex h-9 shrink-0 select-none items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium tabular-nums disabled:cursor-not-allowed disabled:opacity-40 ${state}`;
}

export const field =
  "w-full rounded-xl bg-surface px-3.5 py-3 text-base text-text shadow-[inset_0_0_0_1px_var(--color-line-strong)] placeholder:text-faint focus-visible:outline-offset-0 md:text-sm";

export const label = "text-xs font-medium uppercase tracking-[0.08em] text-faint";
