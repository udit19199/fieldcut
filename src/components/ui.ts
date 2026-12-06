type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "sm" | "xs";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-ink hover:bg-[#d6fa80] disabled:bg-raised disabled:text-text disabled:shadow-[inset_0_0_0_1px_var(--color-line-2)] disabled:hover:bg-raised",
  secondary: "bg-raised text-text shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-hover",
  ghost: "text-muted hover:bg-hover hover:text-text",
};

const SIZES: Record<Size, string> = {
  md: "h-10 px-4 text-body rounded-[10px]",
  sm: "h-8 px-3 text-label rounded-lg",
  xs: "h-7 px-2.5 text-meta rounded-md",
};

export function button(variant: Variant = "secondary", size: Size = "md"): string {
  return `press inline-flex shrink-0 select-none items-center justify-center gap-1.5 font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]}`;
}

export function chip(selected: boolean): string {
  const state = selected
    ? "bg-pressed text-text shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
    : "bg-raised text-muted shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover hover:text-text";
  return `press inline-flex h-8 shrink-0 select-none items-center gap-1.5 rounded-lg px-2.5 text-label font-medium tnum disabled:cursor-not-allowed disabled:opacity-40 ${state}`;
}

export const field =
  "w-full rounded-[10px] bg-raised px-3 py-2.5 text-base text-text shadow-[inset_0_0_0_1px_var(--color-line-2)] placeholder:text-faint focus-visible:outline-offset-0 md:text-body";

export const label = "text-caps font-medium uppercase text-faint";

export const kbd =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-white/[0.06] px-1 font-mono text-[11px] text-muted shadow-[inset_0_0_0_1px_var(--color-line)]";

export const FRAME = "media-frame relative block aspect-video w-full overflow-hidden rounded-xl bg-raised";
